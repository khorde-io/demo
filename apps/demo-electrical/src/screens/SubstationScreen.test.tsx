// @vitest-environment happy-dom
import axe from "axe-core";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { AppShell, HmiProvider } from "@khorde/hmi-react";
import { boot } from "../boot.ts";
import { plant } from "../plant.ts";
import { SubstationScreen } from "./SubstationScreen.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const booted = await boot("mock");
await booted.hmi.start();
afterAll(() => {
  booted.site?.stop();
  booted.hmi.stop();
});
afterEach(() => vi.restoreAllMocks());

function Screen() {
  const [focus, setFocus] = useState<string | null>(null);
  return <SubstationScreen focus={focus} onFocus={setFocus} />;
}

async function open(small: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(() => Object.assign(new EventTarget(), { matches: small }) as unknown as MediaQueryList);
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () =>
    root.render(
      <HmiProvider hmi={booted.hmi}>
        <AppShell header={null} compactNav={<nav />}>
          <Screen />
        </AppShell>
      </HmiProvider>,
    ),
  );
  await act(async () => new Promise((r) => setTimeout(r, 100)));
  const button = (text: string) => {
    const b = [...container.querySelectorAll("button")].find((x) => x.textContent?.includes(text));
    if (!b) throw new Error(`No button "${text}"`);
    return b;
  };
  return { container, button, click: (el: HTMLElement) => act(async () => el.click()), close: () => (act(() => root.unmount()), container.remove()) };
}

describe("the substation on a small display", () => {
  it("lists every bay and transformer, with its alarm", async () => {
    const s = await open(true);
    const rows = [...s.container.querySelectorAll(".bay-row")];
    expect(rows).toHaveLength(plant.bays.length + plant.transformers.length);
    expect(s.button("WTG 07–12").querySelector(".kh-alarm-indicator")).not.toBeNull();
    expect(s.button("WTG 01–06").querySelector(".kh-alarm-indicator")).toBeNull();
    expect(s.container.querySelector(".sld")).toBeNull();
    const result = await axe.run(s.container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
    s.close();
  });

  it("opens a bay's faceplate and gives the focus back to its row", async () => {
    const s = await open(true);
    const row = s.button("WTG 01–06");
    row.focus();
    await s.click(row);
    expect(s.container.querySelector('[role="dialog"] h2')?.textContent).toBe("F1");
    await s.click(s.container.querySelector(".kh-fp-close") as HTMLElement);
    expect(document.activeElement).toBe(row);
    s.close();
  });

  it("has the single-line one tap away", async () => {
    const s = await open(true);
    await s.click(s.button("Single-line"));
    expect(s.container.querySelector(".kh-panzoom .sld")).not.toBeNull();
    expect(s.container.querySelector(".bays")).toBeNull();
    s.close();
  });
});

it("a large display shows the single-line alone", async () => {
  const s = await open(false);
  expect(s.container.querySelector(".sld")).not.toBeNull();
  expect(s.container.querySelector(".kh-panzoom, .bays, .stage-views")).toBeNull();
  s.close();
});
