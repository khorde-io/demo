/**
 * The hub's alarm load test: how many alarm changes a second the backend
 * takes in and reports. It drives the 500 perf alarms of the perf agent
 * config (`site-config/vds-agents.perf.yaml`) straight into the wind farm
 * REST agent, faster at each step, and listens to the hub's active alarm
 * subscription for them. No browser is involved, so the numbers are the
 * hub's (agent → broker → alarm service → subscription), not the HMI's.
 *
 * At each step it reports the changes sent and received a second, those lost
 * or coalesced, the latency, how many reached the event journal, and the CPU
 * of the containers named in DOCKER_STATS. The ramp stops at the first step
 * the hub didn't keep up with (see `verdict`), unless KEEP_GOING=1.
 *
 * Environment:
 *   KHORDE_TOKEN or KHORDE_KEY_FILE   an access token, or a Zitadel service-account key
 *   KHORDE_AUTH        http://auth.localhost:9310   (with KHORDE_KEY_FILE)
 *   KHORDE_PROJECT     khorde_scada
 *   HUB_HTTP           http://localhost:8085/
 *   HUB_WS             ws://localhost:8085/
 *   WINDFARM_AGENT_URL http://localhost:9092
 *   RATES              50,100,250,500,1000,2000,4000   (alarm changes a second)
 *   STEP_SECONDS       30
 *   ALARMS             500
 *   SETTLE_MS          10000  (wait for stragglers after each step)
 *   DOCKER_STATS       e.g. khorde-hub-hub-1,khorde-hub-questdb-1
 *   KEEP_GOING         1 to run every step
 *   ACK                0 to leave the perf alarms unacknowledged at the end
 *   OUT                alarm-load-<time>.json
 */

import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { createPerfGenerator, perfAlarmEquipment, PERF_ALARMS } from "../perf.ts";
import { driverPath } from "../plant.ts";
import { createPublisher } from "../sim/publisher.ts";
import { createHubClient, serviceAccountTokens, type TokenSource } from "./hub.ts";
import { createChangeTally, verdict, type AlarmStateName, type TallyResult, type Verdict } from "./tally.ts";

const env = (k: string, d: string) => process.env[k] ?? d;
const log = (msg: string) => console.log(`${new Date().toISOString()} ${msg}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const ALARM_CHANGES = /* GraphQL */ `
  subscription ($areas: [String!]!) {
    activeAlarmChanges(areas: $areas) { kind instanceId alarm { key instanceId area state stateAt ack } }
  }
`;
const JOURNAL = /* GraphQL */ `
  query ($filter: EventFilter, $first: Int!, $after: String) {
    eventJournal(filter: $filter, order: ASC, first: $first, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes { ... on AlarmJournalEvent { area } }
    }
  }
`;
const ACK = /* GraphQL */ `
  mutation ($key: ID!, $instanceId: UUID!) { ackAlarm(key: $key, instanceId: $instanceId, note: "alarm load test") { status } }
`;

interface Change {
  kind: "SYNCED" | "UPSERT" | "REMOVE";
  instanceId: string | null;
  alarm: { key: string; instanceId: string; area: string; state: AlarmStateName | "Event"; stateAt: string; ack: string } | null;
}

interface StepReport {
  rate: number;
  periodMs: number;
  seconds: number;
  sentPerSec: number;
  receivedPerSec: number;
  tally: TallyResult;
  journal: { expected: number; found: number } | null;
  cpu: Record<string, number>;
  verdict: Verdict;
}

function tokenSource(): TokenSource {
  const token = process.env.KHORDE_TOKEN;
  if (token) return async () => token;
  const keyFile = process.env.KHORDE_KEY_FILE;
  if (keyFile) return serviceAccountTokens(keyFile, env("KHORDE_AUTH", "http://auth.localhost:9310"), env("KHORDE_PROJECT", "khorde_scada"));
  throw new Error("Set KHORDE_TOKEN (an access token) or KHORDE_KEY_FILE (a service-account key)");
}

/** The highest CPU each container showed, sampled every few seconds while `running()`. */
async function sampleCpu(names: readonly string[], running: () => boolean): Promise<Record<string, number>> {
  const peak: Record<string, number> = {};
  while (names.length > 0 && running()) {
    try {
      const { stdout } = await promisify(execFile)("docker", ["stats", "--no-stream", "--format", "{{.Name}} {{.CPUPerc}}", ...names]);
      for (const line of stdout.trim().split("\n")) {
        const [name, cpu] = line.split(" ");
        if (name && cpu) peak[name] = Math.max(peak[name] ?? 0, Number.parseFloat(cpu));
      }
    } catch {
      return peak;
    }
    await sleep(2000);
  }
  return peak;
}

async function main() {
  const rates = env("RATES", "50,100,250,500,1000,2000,4000").split(",").map(Number);
  const stepMs = Number(env("STEP_SECONDS", "30")) * 1000;
  const alarms = Number(env("ALARMS", String(PERF_ALARMS)));
  const settleMs = Number(env("SETTLE_MS", "10000"));
  const containers = env("DOCKER_STATS", "").split(",").filter(Boolean);
  const hub = createHubClient({ http: env("HUB_HTTP", "http://localhost:8085/"), ws: env("HUB_WS", "ws://localhost:8085/"), token: tokenSource() });
  const agent = createPublisher({ url: env("WINDFARM_AGENT_URL", "http://localhost:9092"), maxQueue: 1_000_000, log });

  // What the subscription says, for the tally and for the clean-up at the end.
  let tally = createChangeTally();
  let synced = false;
  let onSynced = () => {};
  const ready = new Promise<void>((r) => (onSynced = r));
  const listed = new Map<string, NonNullable<Change["alarm"]>>();
  const stop = await hub.subscribe<{ activeAlarmChanges: Change }>(
    ALARM_CHANGES,
    { areas: ["perfalarm.>"] },
    ({ activeAlarmChanges: c }) => {
      const at = Date.now();
      if (c.kind === "SYNCED") {
        synced = true;
        onSynced();
      }
      else if (c.kind === "REMOVE" && c.instanceId) listed.delete(c.instanceId);
      else if (c.kind === "UPSERT" && c.alarm) {
        const before = listed.get(c.alarm.instanceId);
        listed.set(c.alarm.instanceId, c.alarm);
        // Only state changes count; an acknowledgement is an upsert too.
        if (synced && c.alarm.state !== "Event" && before?.state !== c.alarm.state) tally.received(c.alarm.area, c.alarm.state, at, Date.parse(c.alarm.stateAt));
      }
    },
    (err) => log(`subscription: ${err.message}`),
  );
  await ready;
  log(`Subscribed; ${listed.size} perf alarms listed. Returning all ${alarms} to normal first.`);
  const at = Date.now();
  await agent.publish(Array.from({ length: alarms }, (_, i) => ({ addr: driverPath(perfAlarmEquipment(i), "v"), value: 0, quality: true, at })));
  await sleep(3000);

  // What the containers use with no load, to read the steps against.
  let idling = true;
  const idleCpu = sampleCpu(containers, () => idling);
  await sleep(10_000);
  idling = false;
  const idle = await idleCpu;
  log(`Idle CPU: ${Object.entries(idle).map(([n, c]) => `${n} ${c.toFixed(0)}%`).join(", ") || "not sampled"}`);

  const reports: StepReport[] = [];
  for (const rate of rates) {
    // Each alarm changes once a period: `alarms` of them make `rate` changes a second.
    const periodMs = (alarms * 1000) / rate;
    const gen = createPerfGenerator({ alarmPeriodMs: periodMs, maxAlarms: alarms });
    tally = createChangeTally();
    const send = (list: ReturnType<typeof gen.tick>, steady = true) => {
      for (const r of list) tally.sent(r, steady);
      return agent.publish(list);
    };
    log(`Step ${rate}/s: ${alarms} alarms, each changing every ${Math.round(periodMs)} ms, for ${stepMs / 1000} s`);
    const started = Date.now();
    let running = true;
    const cpu = sampleCpu(containers, () => running);
    gen.start(0, 1, alarms);
    while (Date.now() - started < stepMs) {
      void send(gen.tick(Date.now()));
      await sleep(20);
    }
    const sentFor = (Date.now() - started) / 1000;
    gen.stop();
    await send(gen.drain() ?? [], false);
    // Let the queue empty and the stragglers arrive.
    const deadline = Date.now() + settleMs;
    while (Date.now() < deadline && tally.waiting() > 0) {
      await agent.publish([]);
      await sleep(100);
    }
    running = false;
    const result = tally.result();
    const ended = Date.now();
    const expected = result.sent + result.burst;
    const journal = await settledJournal(hub, started - 1000, ended, expected).catch((err: Error) => {
      log(`journal: ${err.message}`);
      return null;
    });
    const step: StepReport = {
      rate,
      periodMs,
      seconds: sentFor,
      sentPerSec: result.sent / sentFor,
      receivedPerSec: result.receivedSteady / sentFor,
      tally: result,
      journal: journal === null ? null : { expected, found: journal },
      cpu: await cpu,
      verdict: verdict(result),
    };
    reports.push(step);
    log(describe(step));
    if (!step.verdict.keptUp && env("KEEP_GOING", "0") !== "1") break;
    await sleep(3000);
  }

  if (env("ACK", "1") !== "0") {
    const unacked = [...listed.values()].filter((a) => a.ack === "NOT_ACK");
    log(`Acknowledging the ${unacked.length} perf alarms left in the list`);
    for (let i = 0; i < unacked.length; i += 20) {
      await Promise.all(unacked.slice(i, i + 20).map((a) => hub.query(ACK, { key: a.key, instanceId: a.instanceId }).catch(() => null)));
    }
  }
  stop();
  printTable(reports);
  const out = env("OUT", `alarm-load-${new Date().toISOString().replaceAll(":", "-")}.json`);
  await writeFile(out, JSON.stringify({ idleCpu: idle, steps: reports }, null, 2));
  log(`Wrote ${out}`);
  process.exit(0);
}

/** The journal count once it stops growing (it is written behind the subscription), or reaches `expected`; at most 30 s. */
async function settledJournal(hub: ReturnType<typeof createHubClient>, from: number, to: number, expected: number): Promise<number> {
  let last = -1;
  for (let i = 0; i < 15; i++) {
    const n = await countJournal(hub, from, to);
    if (n >= expected || n === last) return n;
    last = n;
    await sleep(2000);
  }
  return last;
}

/** Alarm rows of perf alarms in the journal between the two times. */
async function countJournal(hub: ReturnType<typeof createHubClient>, from: number, to: number): Promise<number> {
  const filter = { timestamp: { from: new Date(from).toISOString(), to: new Date(to).toISOString() }, kinds: ["ALARM_SET", "ALARM_RESET"] };
  let after: string | null = null;
  let count = 0;
  for (;;) {
    const d: { eventJournal: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: { area?: string }[] } } = await hub.query(JOURNAL, { filter, first: 10_000, after });
    count += d.eventJournal.nodes.filter((n) => n.area?.startsWith("perfalarm.")).length;
    if (!d.eventJournal.pageInfo.hasNextPage) return count;
    after = d.eventJournal.pageInfo.endCursor;
  }
}

const ms = (n: number | undefined) => (n === undefined ? "—" : `${Math.round(n)}`);

function describe(s: StepReport): string {
  const l = s.tally.latency;
  return [
    `${s.rate}/s → sent ${s.sentPerSec.toFixed(0)}/s, received ${s.receivedPerSec.toFixed(0)}/s`,
    `missing ${s.tally.missing}, coalesced ${s.tally.coalesced}, unexpected ${s.tally.unexpected}, end burst ${s.tally.burst}`,
    `latency p50/p95/p99/max ${ms(l?.p50)}/${ms(l?.p95)}/${ms(l?.p99)}/${ms(l?.max)} ms`,
    s.journal ? `journal ${s.journal.found}/${s.journal.expected}` : "journal —",
    ...Object.entries(s.cpu).map(([n, c]) => `${n} ${c.toFixed(0)}% CPU`),
    s.verdict.keptUp ? "KEPT UP" : `FELL BEHIND: ${s.verdict.reason}`,
  ].join(" · ");
}

function printTable(reports: readonly StepReport[]) {
  console.log("\n| Target | Sent/s | Received/s | Missing | Coalesced | Latency p50 / p95 / max (ms) | Journal | CPU peak | Kept up |");
  console.log("|---|---|---|---|---|---|---|---|---|");
  for (const s of reports) {
    const l = s.tally.latency;
    const cpu = Object.entries(s.cpu).map(([n, c]) => `${n.replace(/^khorde-hub-|-1$/g, "")} ${c.toFixed(0)}%`).join(", ") || "—";
    console.log(
      `| ${s.rate}/s | ${s.sentPerSec.toFixed(0)} | ${s.receivedPerSec.toFixed(0)} | ${s.tally.missing} | ${s.tally.coalesced} | ${ms(l?.p50)} / ${ms(l?.p95)} / ${ms(l?.max)} | ${s.journal ? `${s.journal.found}/${s.journal.expected}` : "—"} | ${cpu} | ${s.verdict.keptUp ? "yes" : `no: ${s.verdict.reason}`} |`,
    );
  }
  const best = reports.filter((s) => s.verdict.keptUp).at(-1);
  console.log(best ? `\nHighest rate the hub kept up with: ${best.rate} alarm changes/s.` : "\nThe hub didn't keep up with any step.");
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
