import { describe, expect, it } from "vitest";
import { createPerfGenerator } from "../perf.ts";
import { areaOf, createChangeTally, percentiles, verdict } from "./tally.ts";

const report = (i: number, value: 0 | 1, at: number) => ({ addr: `perfalarm.a000${i}.v`, value, quality: true, at });

describe("alarm load tally", () => {
  it("matches each reported change to the one sent, with its latency", () => {
    const t = createChangeTally();
    t.sent(report(1, 1, 1000));
    t.sent(report(2, 1, 1010));
    t.sent(report(1, 0, 1500));
    t.received("perfalarm.a0001", "Set", 1040);
    t.received("perfalarm.a0002", "Set", 1030);
    expect(t.waiting()).toBe(1);
    t.received("perfalarm.a0001", "Reset", 1600);
    expect(t.result()).toMatchObject({ sent: 3, received: 3, coalesced: 0, missing: 0, unexpected: 0, latency: { p50: 40, max: 100 } });
  });

  it("counts changes the hub jumped over as coalesced, and what never came as missing", () => {
    const t = createChangeTally();
    t.sent(report(1, 1, 0));
    t.sent(report(1, 0, 100));
    t.sent(report(1, 1, 200));
    t.sent(report(2, 1, 0));
    // The hub reported a0001's last state only, a0002 not at all, and something nobody sent.
    t.received("perfalarm.a0001", "Set", 300, 200);
    t.received("perfalarm.a0003", "Set", 300);
    expect(t.result()).toMatchObject({ sent: 4, received: 1, coalesced: 2, missing: 1, unexpected: 1 });
    expect(verdict(t.result()).keptUp).toBe(false);
  });

  it("without a state time, takes the oldest change of that state", () => {
    const t = createChangeTally();
    t.sent(report(1, 1, 0));
    t.sent(report(1, 0, 100));
    t.sent(report(1, 1, 200));
    t.received("perfalarm.a0001", "Set", 300);
    expect(t.result()).toMatchObject({ received: 1, coalesced: 0, missing: 2 });
  });

  it("says a step kept up only with nothing lost and a short p95", () => {
    const ok = { sent: 10_000, burst: 0, received: 10_000, receivedSteady: 10_000, coalesced: 0, missing: 0, unexpected: 0, latency: { p50: 20, p95: 80, p99: 120, max: 300 } };
    expect(verdict(ok)).toEqual({ keptUp: true, reason: null });
    expect(verdict({ ...ok, missing: 5 }).keptUp).toBe(true);
    expect(verdict({ ...ok, missing: 20 }).reason).toContain("20 of 10000");
    expect(verdict({ ...ok, latency: { ...ok.latency, p95: 2500 } }).reason).toContain("p95 2500 ms");
  });

  it("matches a burst but keeps it out of the steady count and latency", () => {
    const t = createChangeTally();
    t.sent(report(1, 1, 0));
    t.sent(report(1, 0, 100), false);
    t.received("perfalarm.a0001", "Set", 10);
    t.received("perfalarm.a0001", "Reset", 5000);
    expect(t.result()).toMatchObject({ sent: 1, burst: 1, received: 2, receivedSteady: 1, missing: 0, latency: { max: 10 } });
  });

  it("takes the area from the address and orders percentiles", () => {
    expect(areaOf("perfalarm.a0042.v")).toBe("perfalarm.a0042");
    expect(percentiles([5, 1, 3, 2, 4])).toEqual({ p50: 3, p95: 5, p99: 5, max: 5 });
    expect(percentiles([])).toBeNull();
  });

  it("drives alarms at the rate asked for with a shorter period", () => {
    let now = 0;
    const gen = createPerfGenerator({ alarmPeriodMs: 100, random: () => 0.5, now: () => now });
    gen.start(0, 1, 50);
    let changes = 0;
    for (now = 20; now <= 10_000; now += 20) changes += gen.tick(now).length;
    // 50 alarms changing every 100 ms: 500 a second.
    expect(changes).toBeGreaterThanOrEqual(4990);
    expect(changes).toBeLessThanOrEqual(5000);
  });
});
