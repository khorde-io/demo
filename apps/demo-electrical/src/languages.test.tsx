// @vitest-environment happy-dom
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { coreMessages, coreMessagesPtBR, pointId, type Catalog, type Dictionary } from "@khorde/hmi-core";
import { HmiProvider, LanguagePicker, reactMessages, reactMessagesPtBR } from "@khorde/hmi-react";
import { boot } from "./boot.ts";
import { projectCatalog } from "./dictionary.ts";
import { projectCatalogPtBR } from "./dictionary.pt-BR.ts";
import { EquipmentFaceplate } from "./faceplates/EquipmentFaceplate.tsx";
import { focusOf } from "./navigation.ts";
import { plant } from "./plant.ts";
import { AlarmsScreen } from "./screens/AlarmsScreen.tsx";
import { CommsScreen } from "./screens/CommsScreen.tsx";
import { EventsScreen } from "./screens/EventsScreen.tsx";
import { OverviewScreen } from "./screens/OverviewScreen.tsx";
import { SubstationScreen } from "./screens/SubstationScreen.tsx";
import { TrendsScreen } from "./screens/TrendsScreen.tsx";
import { WindFarmScreen } from "./screens/WindFarmScreen.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** "a.b.c" → text, for every message of a dictionary. */
function flat(d: Dictionary, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(d)) {
    if (typeof v === "string") out.set(prefix + k, v);
    else for (const [key, text] of flat(v, `${prefix}${k}.`)) out.set(key, text);
  }
  return out;
}

const en = projectCatalog(plant);
const pt = projectCatalogPtBR(plant);
const messages = (core: Dictionary, react: Dictionary, project: Catalog) => new Map([...flat(core), ...flat(react), ...flat(project.messages ?? {})]);
const enTexts = messages(coreMessages, reactMessages, en);
const ptTexts = messages(coreMessagesPtBR, reactMessagesPtBR, pt);

describe("the Portuguese catalogs", () => {
  it("cover the plant as the English ones do", () => {
    for (const part of ["equipment", "states", "points", "units"] as const) {
      expect(Object.keys(pt[part] ?? {})).toEqual(expect.arrayContaining(Object.keys(en[part] ?? {})));
    }
    for (const [pattern, labels] of Object.entries(en.states ?? {})) expect(Object.keys(pt.states?.[pattern] ?? {})).toEqual(Object.keys(labels));
  });

  it("have every message, with the same placeholders", () => {
    const slots = (s: string | undefined) => [...(s ?? "").matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    expect([...enTexts.keys()].filter((key) => !ptTexts.has(key))).toEqual([]);
    expect([...enTexts].filter(([key, text]) => slots(ptTexts.get(key)).join() !== slots(text).join())).toEqual([]);
  });

  it("make a switch's state agree with the switch", async () => {
    hmi.language.set("pt-BR");
    expect(hmi.i18n.stateLabel(pointId("vds.sub.mv.a.f1.cb", "pos"), 1)).toBe("Fechado");
    expect(hmi.i18n.stateLabel(pointId("vds.sub.mv.a.f1.ds", "pos"), 1)).toBe("Fechada");
  });

  it("name each piece of equipment differently", () => {
    const names = Object.values(pt.equipment ?? {});
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });

  it("describe every interlock of the plant", () => {
    const described = pt.messages?.interlockDescription as Dictionary;
    expect(Object.keys(described).sort()).toEqual(plant.interlocks.map((i) => i.key).sort());
  });
});

const booted = await boot("mock");
const { hmi } = booted;
await hmi.start();
afterAll(() => {
  booted.site?.stop();
  hmi.stop();
});

const noop = () => {};

async function show(node: ReactNode) {
  const container = document.createElement("main");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(<HmiProvider hmi={hmi}>{node}</HmiProvider>));
  await act(async () => new Promise((r) => setTimeout(r, 100)));
  cleanup = () => {
    act(() => root.unmount());
    container.remove();
  };
  return container;
}

let cleanup = noop;
afterEach(() => {
  cleanup();
  cleanup = noop;
  hmi.language.set("en");
});

/** Every text and accessible name on screen. */
function words(container: HTMLElement): string[] {
  const out: string[] = [];
  const walk = document.createTreeWalker(container, 4);
  while (walk.nextNode()) out.push(walk.currentNode.textContent ?? "");
  for (const el of container.querySelectorAll("[aria-label], [title], [placeholder]")) {
    for (const a of ["aria-label", "title", "placeholder"]) out.push(el.getAttribute(a) ?? "");
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

/** English texts that are not also right in Portuguese ("Normal", "Trip"). */
const portuguese = new Set([...ptTexts.values(), ...Object.values(pt.points ?? {}), ...Object.values(pt.equipment ?? {})]);
const onlyEnglish = new Set([...enTexts.values(), ...Object.values(en.points ?? {}), ...Object.values(en.equipment ?? {})].filter((s) => s.length > 2 && !portuguese.has(s)));

describe("the screens in Portuguese", () => {
  const faceplate = (id: string) => () => {
    const focus = focusOf(id);
    if (!focus) throw new Error(id);
    return <EquipmentFaceplate focus={focus} onClose={noop} />;
  };

  it.each<[string, () => ReactNode]>([
    ["overview", () => <OverviewScreen onNavigate={noop} />],
    ["substation", () => <SubstationScreen focus={null} onFocus={noop} />],
    ["wind farm", () => <WindFarmScreen focus={null} onFocus={noop} />],
    ["alarms", () => <AlarmsScreen onNavigate={noop} />],
    ["events", () => <EventsScreen />],
    ["trends", () => <TrendsScreen />],
    ["comms", () => <CommsScreen agents={hmi.agents} onOpenTurbine={noop} />],
    ["bay faceplate", faceplate("vds.sub.mv.a.f1.cb")],
    ["transformer faceplate", faceplate("vds.sub.tr2")],
    ["turbine faceplate", faceplate("vds.wf.f3.t14")],
  ])("%s has no English text and no bare keys", async (_name, screen) => {
    hmi.language.set("pt-BR");
    const seen = words(await show(screen()));
    expect(seen.length).toBeGreaterThan(5);
    expect(seen.filter((s) => onlyEnglish.has(s) || enTexts.has(s))).toEqual([]);
  });
});

describe("the language picker", () => {
  it("changes what is on screen, and marks the document", async () => {
    const container = await show(
      <>
        <LanguagePicker />
        <AlarmsScreen onNavigate={noop} />
      </>,
    );
    const select = container.querySelector("select") as HTMLSelectElement;
    expect([...select.options].map((o) => o.text)).toEqual(["English", "Português (Brasil)"]);
    expect(container.textContent).toContain("Newest first");
    await act(async () => {
      select.value = "pt-BR";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(container.textContent).toContain("Mais recentes");
    expect(container.textContent).not.toContain("Newest first");
    expect(document.documentElement.lang).toBe("pt-BR");
  });
});
