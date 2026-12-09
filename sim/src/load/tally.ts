/**
 * Bookkeeping for the hub's alarm load test: every alarm change sent to the
 * agent waits, per alarm, until the hub's active alarm subscription reports
 * it. A change that arrives is matched by its state time, when the hub kept
 * the acquisition time, else to the oldest one waiting with the same state;
 * the ones it jumps over were coalesced (the hub reported only a later state).
 * Latency runs from the moment the change was produced to the moment it
 * arrived here, so it covers the agent, the alarm service and the subscription.
 * Changes sent outside the steady load (the burst of returns at the end of a
 * step) are matched too, but left out of `sent` and the latency.
 */

import type { Report } from "../sim/field.ts";

export type AlarmStateName = "Set" | "Reset";

export interface Percentiles {
  p50: number;
  p95: number;
  p99: number;
  max: number;
}

export interface TallyResult {
  /** Changes of the steady load. */
  sent: number;
  /** Changes sent in a burst after it, counted apart. */
  burst: number;
  received: number;
  /** Of those, changes of the steady load. */
  receivedSteady: number;
  /** Changes the hub skipped by reporting a later state of the same alarm. */
  coalesced: number;
  /** Changes still waiting: never reported. */
  missing: number;
  /** Reports of a state nothing was waiting for (e.g. from another source). */
  unexpected: number;
  latency: Percentiles | null;
}

export interface ChangeTally {
  sent(report: Report, steady?: boolean): void;
  /** `stateAt` is the alarm's state time as the hub reports it. */
  received(area: string, state: AlarmStateName, at: number, stateAt?: number): void;
  /** Changes not reported yet. */
  waiting(): number;
  result(): TallyResult;
}

/** The alarm area of a perf report: its address without the point name. */
export const areaOf = (addr: string) => addr.slice(0, addr.lastIndexOf("."));

export function percentiles(values: readonly number[]): Percentiles | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] as number;
  return { p50: at(0.5), p95: at(0.95), p99: at(0.99), max: sorted[sorted.length - 1] as number };
}

export function createChangeTally(): ChangeTally {
  const pending = new Map<string, { state: AlarmStateName; at: number; steady: boolean }[]>();
  const latencies: number[] = [];
  let sent = 0;
  let burst = 0;
  let received = 0;
  let receivedSteady = 0;
  let coalesced = 0;
  let unexpected = 0;
  let waiting = 0;

  return {
    sent(report, steady = true) {
      const area = areaOf(report.addr);
      const queue = pending.get(area) ?? [];
      queue.push({ state: report.value === 1 ? "Set" : "Reset", at: report.at, steady });
      pending.set(area, queue);
      if (steady) sent++;
      else burst++;
      waiting++;
    },
    received(area, state, at, stateAt) {
      const queue = pending.get(area);
      const exact = queue && stateAt !== undefined ? queue.findIndex((c) => c.state === state && Math.abs(c.at - stateAt) <= 1) : -1;
      const i = exact >= 0 ? exact : queue ? queue.findIndex((c) => c.state === state) : -1;
      if (!queue || i < 0) {
        unexpected++;
        return;
      }
      const change = queue[i] as { at: number; steady: boolean };
      if (change.steady) {
        latencies.push(at - change.at);
        receivedSteady++;
      }
      queue.splice(0, i + 1);
      received++;
      coalesced += i;
      waiting -= i + 1;
    },
    waiting: () => waiting,
    result: () => ({ sent, burst, received, receivedSteady, coalesced, missing: waiting, unexpected, latency: percentiles(latencies) }),
  };
}

export interface Verdict {
  keptUp: boolean;
  reason: string | null;
}

/**
 * Whether the hub kept up with a step: every change reported (0.1 % slack),
 * at the rate it was sent, and no change older than `maxP95Ms` at the 95th percentile.
 */
export function verdict(r: TallyResult, maxP95Ms = 2000): Verdict {
  const lost = r.missing + r.coalesced;
  const all = r.sent + r.burst;
  if (r.sent === 0) return { keptUp: false, reason: "nothing was sent" };
  if (lost > all * 0.001) return { keptUp: false, reason: `${lost} of ${all} changes not reported (${r.missing} missing, ${r.coalesced} coalesced)` };
  if (r.latency && r.latency.p95 > maxP95Ms) return { keptUp: false, reason: `latency p95 ${Math.round(r.latency.p95)} ms is above ${maxP95Ms} ms` };
  return { keptUp: true, reason: null };
}
