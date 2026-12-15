// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "../test-dom.tsx";
import { PanZoom, scalesFor } from "./PanZoom.tsx";

afterEach(() => vi.unstubAllGlobals());

describe("scales", () => {
  it("go from all of the drawing to at least twice its size", () => {
    const s = scalesFor({ width: 1800, height: 1080 }, { width: 375, height: 540 });
    expect(s.whole).toBeCloseTo(375 / 1800);
    expect(s.filled).toBeCloseTo(540 / 1080);
    expect(s.max).toBe(2);
    expect(scalesFor({ width: 100, height: 100 }, { width: 500, height: 400 }).max).toBe(5);
  });
});

describe("pan and zoom", () => {
  it("opens filling the frame, steps within its limits, and shows all", async () => {
    let measured = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(cb: () => void) {
          measured = cb;
        }
        observe() {}
        disconnect() {}
      },
    );
    const m = await mount(<PanZoom width={1800} height={1080}>drawing</PanZoom>);
    const view = m.container.querySelector(".kh-panzoom-view") as HTMLElement;
    Object.defineProperties(view, { clientWidth: { value: 360 }, clientHeight: { value: 600 } });
    await act(async () => measured());
    const width = () => parseFloat((m.container.querySelector(".kh-panzoom-drawing") as HTMLElement).style.width);
    expect(width()).toBeCloseTo(900);
    await m.click(m.button("Zoom in"));
    expect(width()).toBeCloseTo(1350);
    for (let i = 0; i < 5; i++) await m.click(m.button("Zoom in"));
    expect(width()).toBeCloseTo(3600);
    expect(m.button("Zoom in").getAttribute("aria-disabled")).toBe("true");
    await m.click(m.button("Show all"));
    expect(width()).toBeCloseTo(360);
    expect(m.button("Zoom out").getAttribute("aria-disabled")).toBe("true");
    m.unmount();
  });
});
