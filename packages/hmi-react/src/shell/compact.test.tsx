// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { writable, type ConnectionState, type Heartbeat } from "@khorde/hmi-core";
import type { HmiServices } from "../context.tsx";
import { mount } from "../test-dom.tsx";
import { BottomNav } from "./BottomNav.tsx";
import { AppShell, Footer, Header } from "./shell.tsx";

const NAV = ["Overview", "Substation", "Wind farm", "Alarms", "Trends", "Comms"].map((label) => ({ id: label.toLowerCase(), label }));
const small = (matches: boolean) => vi.spyOn(window, "matchMedia").mockImplementation(() => Object.assign(new EventTarget(), { matches }) as unknown as MediaQueryList);
const online = { backend: { connection: writable<ConnectionState>("online") } as unknown as HmiServices["backend"] };
const beats = (status: Heartbeat["status"]) => new Map([["a", { id: "a", status, lastSeenAt: null }]]);

afterEach(() => vi.restoreAllMocks());

describe("compact shell", () => {
  const shell = (extra: { canvas?: { width: number; height: number }; compactNav?: null } = {}) => (
    <AppShell
      header={<Header site={{ name: "VDS" }} nav={NAV} active="overview" breadcrumb={[{ label: "Site" }]} now={new Date(0)} />}
      footer={<Footer>v0.1</Footer>}
      {...(extra.compactNav === null ? {} : { compactNav: <BottomNav nav={NAV} active="overview" /> })}
      {...(extra.canvas ? { canvas: extra.canvas } : {})}
    >
      view
    </AppShell>
  );

  it("moves the one menu to the bottom on a small display", async () => {
    small(true);
    const m = await mount(shell(), online);
    expect(m.container.querySelectorAll("nav")).toHaveLength(1);
    expect(m.container.querySelector("nav .kh-bottom-bar")).not.toBeNull();
    expect(m.container.querySelector("footer")).toBeNull();
    m.unmount();
  });

  it.each([
    ["on a large display", false, {}],
    ["on a fixed canvas", true, { canvas: { width: 1920, height: 1080 } }],
    ["without a menu to replace the header's", true, { compactNav: null }],
  ])("keeps the full frame %s", async (_name, matches, extra) => {
    small(matches);
    const m = await mount(shell(extra), online);
    expect(m.container.querySelector(".kh-shell--compact")).toBeNull();
    expect(m.container.querySelector(".kh-nav")).not.toBeNull();
    expect(m.container.querySelector("footer")).not.toBeNull();
    m.unmount();
  });
});

describe("bottom menu", () => {
  it("keeps the other pages and the footer under More, and closes on a choice", async () => {
    const onNavigate = vi.fn();
    const m = await mount(<BottomNav nav={NAV} active="comms" onNavigate={onNavigate}>theme picker</BottomNav>, online);
    expect(m.container.textContent).not.toContain("Trends");
    expect(m.button("More").className).toContain("kh-tab--active");
    await m.click(m.button("More"));
    expect(m.container.textContent).toContain("theme picker");
    expect(m.button("Comms").getAttribute("aria-current")).toBe("page");
    await m.click(m.button("Trends"));
    expect(onNavigate).toHaveBeenCalledWith("trends");
    expect(m.button("More").getAttribute("aria-expanded")).toBe("false");
    m.unmount();
  });

  it("closes with Escape and gives focus back to More", async () => {
    const m = await mount(<BottomNav nav={NAV} active="overview" onNavigate={() => {}} />, online);
    await m.click(m.button("More"));
    const trends = m.button("Trends");
    trends.focus();
    await act(async () => trends.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(m.container.querySelector(".kh-more")).toBeNull();
    expect(document.activeElement).toBe(m.button("More"));
    m.unmount();
  });

  it("shows the links' health only when something is not online", async () => {
    const ok = await mount(<BottomNav nav={NAV} agents={beats("online")} />, online);
    expect(ok.container.querySelector('[role="status"]')?.textContent).toBe("");
    ok.unmount();
    const down = await mount(<BottomNav nav={NAV} agents={beats("offline")} />, online);
    expect(down.container.querySelector('[role="status"]')?.textContent).toBe("Agents 0/1 online");
    down.unmount();
  });
});
