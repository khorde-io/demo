// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { mount } from "../test-dom.tsx";
import { FilterBar } from "./FilterBar.tsx";

describe("filter bar", () => {
  it("opens and folds the filters from its button", async () => {
    const m = await mount(<FilterBar active={0}>area</FilterBar>);
    const toggle = m.button("Filters");
    const set = m.container.querySelector(`[id="${toggle.getAttribute("aria-controls")}"]`);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await m.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(set?.className).toContain("kh-filters-set--open");
    m.unmount();
  });

  it("says how many filters are on while they are folded", async () => {
    const m = await mount(<FilterBar active={2}>area</FilterBar>);
    expect(m.button("Filters").textContent).toBe("Filters (2 on)");
    m.unmount();
  });
});
