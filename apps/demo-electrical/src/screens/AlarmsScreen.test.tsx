// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { AppShell, HmiProvider } from "@khorde/hmi-react";
import { boot } from "../boot.ts";
import { AlarmsScreen } from "./AlarmsScreen.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const booted = await boot("mock");
await booted.hmi.start();
afterAll(() => {
  booted.site?.stop();
  booted.hmi.stop();
});
afterEach(() => vi.restoreAllMocks());

async function open(small: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(() => Object.assign(new EventTarget(), { matches: small }) as unknown as MediaQueryList);
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () =>
    root.render(
      <HmiProvider hmi={booted.hmi}>
        <AppShell header={null} compactNav={<nav />}>
          <AlarmsScreen onNavigate={() => {}} />
        </AppShell>
      </HmiProvider>,
    ),
  );
  await act(async () => new Promise((r) => setTimeout(r, 100)));
  const q = <T extends HTMLElement>(s: string) => container.querySelector(s) as T;
  return { q, click: (el: HTMLElement) => act(async () => el.click()), close: () => (act(() => root.unmount()), container.remove()) };
}

describe("alarm details", () => {
  it("take the list's place on a small display, and give it back with focus on the same alarm", async () => {
    const s = await open(true);
    const list = s.q(".page--alarms > section");
    const detail = s.q(".page--alarms > aside");
    expect([list.hidden, detail.hidden]).toEqual([false, true]);
    const alarm = s.q(".kh-table--alarms .kh-link");
    alarm.focus();
    await s.click(alarm);
    expect([list.hidden, detail.hidden]).toEqual([true, false]);
    expect(document.activeElement).toBe(s.q(".detail-back"));
    await s.click(s.q(".detail-back"));
    expect([list.hidden, detail.hidden]).toEqual([false, true]);
    expect(document.activeElement).toBe(alarm);
    s.close();
  });

  it("stay beside the list on a large one", async () => {
    const s = await open(false);
    await s.click(s.q(".kh-table--alarms .kh-link"));
    expect([s.q(".page--alarms > section").hidden, s.q(".page--alarms > aside").hidden]).toEqual([false, false]);
    expect(s.q(".detail-back")).toBeNull();
    s.close();
  });
});
