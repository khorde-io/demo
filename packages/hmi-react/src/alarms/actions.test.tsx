// @vitest-environment happy-dom
import { act } from "react";
import { describe, expect, it } from "vitest";
import { createAlarmStore, SCADA_ROLES, type Alarm } from "@khorde/hmi-core";
import { createMockBackend, createStaticAuth } from "@khorde/hmi-core/mock";
import { mount } from "../test-dom.tsx";
import { EquipmentNotes } from "../faceplate/EquipmentNotes.tsx";
import { useNoteCounts } from "../faceplate/useNoteCounts.ts";
import { AckForm, ShelveForm } from "./AlarmActions.tsx";
import { ShelvedAlarmList } from "./ShelvedAlarmList.tsx";

/** Types into a React-controlled field the way a browser would. */
async function type(field: HTMLTextAreaElement, text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const fieldLabelled = (root: HTMLElement, label: string) => {
  const l = [...root.querySelectorAll("label")].find((x) => x.textContent === label);
  return root.querySelector<HTMLTextAreaElement>(`#${CSS.escape(l?.htmlFor ?? "")}`) as HTMLTextAreaElement;
};

async function setup(roles: string[]) {
  const backend = createMockBackend({ actor: () => ({ id: "u1", display: "sup1" }) });
  const auth = createStaticAuth({ roles });
  const alarms = createAlarmStore(backend, { permissions: auth, publishEveryMs: 0 });
  await alarms.start();
  const raised = backend.raiseAlarm({ name: "wf_f3_t14_state", area: "vds.wf.f3", condition: "fault", severity: "high" });
  return { backend, auth, alarms, alarm: raised as Alarm };
}

describe("alarm actions", () => {
  it("acknowledges with the note written", async () => {
    const { backend, auth, alarms, alarm } = await setup([SCADA_ROLES.viewer, SCADA_ROLES.alarmAck]);
    const m = await mount(<AckForm alarm={alarm} />, { backend, auth, alarms });
    await type(fieldLabelled(m.container, "Note (optional)"), "Reset at the turbine");
    await m.click(m.button("Acknowledge"));
    await m.settle();
    expect(backend.activeAlarms()[0]).toMatchObject({ acked: true, ackNote: "Reset at the turbine", ackedBy: "sup1" });
    m.unmount();
    alarms.stop();
  });

  it("offers shelving only to the shelve role, and needs a reason", async () => {
    const viewer = await setup([SCADA_ROLES.viewer]);
    const hidden = await mount(<ShelveForm alarm={viewer.alarm} />, viewer);
    expect(hidden.container.textContent).toBe("");
    hidden.unmount();
    viewer.alarms.stop();

    const { backend, auth, alarms, alarm } = await setup([SCADA_ROLES.viewer, SCADA_ROLES.alarmShelve]);
    const m = await mount(<ShelveForm alarm={alarm} />, { backend, auth, alarms });
    expect(m.button("Shelve").disabled).toBe(true);
    await type(fieldLabelled(m.container, "Reason"), "Turbine under maintenance");
    await m.click(m.button("Shelve"));
    await m.settle();
    const [shelved] = await backend.shelvedAlarms([]);
    expect(shelved?.shelve).toMatchObject({ mode: "TIMED", reason: "Turbine under maintenance", shelvedBy: "sup1" });
    expect(shelved && shelved.shelve.until.getTime() - shelved.shelve.shelvedAt.getTime()).toBe(15 * 60_000);
    m.unmount();
    alarms.stop();
  });

  it("lists shelved alarms and unshelves one", async () => {
    const { backend, auth, alarms, alarm } = await setup([SCADA_ROLES.viewer, SCADA_ROLES.alarmShelve]);
    await backend.shelveAlarm(alarm.key, { mode: "ONE_SHOT", reason: "Known trip" });
    const m = await mount(<ShelvedAlarmList />, { backend, auth, alarms });
    await m.settle();
    expect(m.container.textContent).toContain("Known trip");
    await m.click(m.button("Unshelve"));
    await m.settle();
    expect(m.container.textContent).toContain("No alarms are shelved");
    expect(await backend.shelvedAlarms([])).toEqual([]);
    m.unmount();
    alarms.stop();
  });
});

describe("equipment notes", () => {
  it("lets an operator add, edit and delete a note", async () => {
    const { backend, auth } = await setup([SCADA_ROLES.operator]);
    const m = await mount(<EquipmentNotes equipment="vds.wf.f3.t14" />, { backend, auth });
    await m.settle();
    expect(m.container.textContent).toContain("No notes on");
    await type(fieldLabelled(m.container, "Add a note"), "Pitch motor 2 replaced");
    await m.click(m.button("Save"));
    await m.settle();
    expect(m.container.textContent).toContain("Pitch motor 2 replaced");
    expect(m.container.textContent).toContain("sup1");

    await m.click(m.button("Edit"));
    await type(fieldLabelled(m.container, "Edit the note"), "Pitch motor 2 replaced, watch it");
    const saves = [...m.container.querySelectorAll("button")].filter((b) => b.textContent === "Save");
    await m.click(saves[1] as HTMLButtonElement);
    await m.settle();
    expect(m.container.textContent).toContain("watch it");

    await m.click(m.button("Delete"));
    await m.settle();
    expect(await backend.notes("vds.wf.f3.t14")).toEqual([]);
    m.unmount();
  });

  it("counts the notes under the patterns, and reads them again after a change", async () => {
    const { backend, auth } = await setup([SCADA_ROLES.operator]);
    await backend.createNote("vds.wf.f3.t14", "Oil sample due");
    await backend.createNote("vds.wf.f3.t14", "Fan 2 noisy");
    await backend.createNote("vds.sub.tr1", "Not on this screen");
    function Counts() {
      const { count, refresh } = useNoteCounts(["vds.wf.>"]);
      return (
        <>
          <output>{["vds.wf.f3.t14", "vds.wf.f3.t15", "vds.sub.tr1"].map(count).join(",")}</output>
          <EquipmentNotes equipment="vds.wf.f3.t15" onChange={refresh} />
        </>
      );
    }
    const m = await mount(<Counts />, { backend, auth });
    await m.settle();
    expect(m.container.querySelector("output")?.textContent).toBe("2,0,0");
    await type(fieldLabelled(m.container, "Add a note"), "Blade inspection booked");
    await m.click(m.button("Save"));
    await m.settle();
    expect(m.container.querySelector("output")?.textContent).toBe("2,1,0");
    m.unmount();
  });

  it("shows notes to a viewer without letting them change any", async () => {
    const { backend, auth } = await setup([SCADA_ROLES.viewer]);
    await backend.createNote("vds.wf.f3.t14", "Oil sample due");
    const m = await mount(<EquipmentNotes equipment="vds.wf.f3.t14" />, { backend, auth });
    await m.settle();
    expect(m.container.textContent).toContain("Oil sample due");
    expect(m.container.querySelector("textarea")).toBeNull();
    expect(m.container.textContent).not.toContain("Delete");
    m.unmount();
  });
});
