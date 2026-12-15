import { AckForm, AlarmIndicator, AlarmList, ShelvedAlarmList, ShelveForm, alarmIndication, useAlarms, useCompact, useI18n } from "@khorde/hmi-react";
import { useEffect, useRef, useState } from "react";
import { focusOf, type PageId } from "../navigation.ts";

const AREAS = [
  { label: "Substation", patterns: ["vds.sub.>"] },
  { label: "Wind farm", patterns: ["vds.wf.>"] },
];

/** The equipment an alarm is about: its measurement's equipment, from the alarm name. */
function equipmentOf(name: string, area: string): string | null {
  // Names are `<equipment with underscores>_<point>`; try the longest equipment id first.
  const parts = name.split("_");
  for (let n = parts.length - 1; n > 0; n--) {
    const id = `vds.${parts.slice(0, n).join(".")}`;
    if (focusOf(id)) return id;
  }
  return focusOf(area) ? area : null;
}

/**
 * L4: the live list with a detail panel, and the shelved alarms under it.
 * Acknowledge (with a note) and shelve here; the history is the event log.
 * On a small display the selected alarm takes the list's place, with a way back.
 */
export function AlarmsScreen({ onNavigate }: { onNavigate: (page: PageId, focus?: string) => void }) {
  const i18n = useI18n();
  const { alarms } = useAlarms();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Bumped after a shelve, so the shelved list reads the hub again.
  const [shelves, setShelves] = useState(0);
  const selected = alarms.find((a) => a.instanceId === selectedId) ?? null;
  const equipment = selected ? equipmentOf(selected.name, selected.area) : null;
  const compact = useCompact();
  const detailOnly = compact && selected !== null;
  const back = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  // The list stays mounted while hidden, so it keeps its filters and page, and
  // focus on the row that was opened brings it back into view.
  useEffect(() => {
    if (!detailOnly) return;
    back.current?.focus();
    return () => opener.current?.focus();
  }, [detailOnly]);
  const select = (id: string) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSelectedId(id);
  };

  return (
    <div className="page page--alarms">
      <section className="page-panel" hidden={detailOnly}>
        <AlarmList areas={AREAS} selectedId={selectedId} onSelect={(a) => select(a.instanceId)} />
        <h2 className="eyebrow">Shelved</h2>
        <ShelvedAlarmList refreshKey={shelves} />
      </section>
      <aside className="page-panel" aria-label="Selected alarm" hidden={compact && !detailOnly}>
        {selected ? (
          <>
            {compact && (
              <button ref={back} type="button" className="kh-btn detail-back" onClick={() => setSelectedId(null)}>
                <span aria-hidden="true">‹</span> Alarm list
              </button>
            )}
            <span className="eyebrow">Selected alarm</span>
            <div className="detail-title">
              <AlarmIndicator priority={selected.priority} indication={alarmIndication(selected)} size={28} />
              <h2>{i18n.alarmText(selected)}</h2>
            </div>
            <dl className="detail-facts">
              <dt>Origin</dt>
              <dd className="mono">{selected.origin}</dd>
              <dt>Area</dt>
              <dd className="mono">{selected.area}</dd>
              <dt>Alarm name</dt>
              <dd className="mono">{selected.name}</dd>
              <dt>Condition</dt>
              <dd className="mono">{selected.condition}</dd>
              <dt>Raised at</dt>
              <dd>{i18n.formatDateTime(selected.setAt, { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })}</dd>
              <dt>Severity</dt>
              <dd>
                {i18n.t(`alarm.severity.${selected.severity}`)} → priority {selected.priority}
              </dd>
              <dt>State</dt>
              <dd>
                {i18n.t(`alarm.state.${selected.state}`)}
                {!selected.originOnline && ` (${i18n.t("alarm.lastKnown")})`} · {selected.ackPending ? i18n.t("alarm.ackPending") : selected.acked ? i18n.t("alarm.acked") : i18n.t("alarm.unacked")}
              </dd>
              {selected.ackNote && (
                <>
                  <dt>Ack note</dt>
                  <dd>{selected.ackNote}</dd>
                </>
              )}
            </dl>
            <p className="note">The text comes from the project dictionary, keyed by alarm name and condition. The API sends only the identifiers.</p>
            <AckForm key={`ack-${selected.instanceId}`} alarm={selected} />
            <ShelveForm
              key={`shelve-${selected.instanceId}`}
              alarm={selected}
              onShelved={() => {
                setSelectedId(null);
                setShelves((n) => n + 1);
              }}
            />
            <div className="detail-actions">
              {equipment && (
                <button type="button" className="kh-btn" onClick={() => onNavigate(equipment.startsWith("vds.wf.") ? "windfarm" : "substation", equipment)}>
                  Show {i18n.equipmentName(equipment)}
                </button>
              )}
            </div>
          </>
        ) : (
          <p className="note">Select an alarm to see its details.</p>
        )}
      </aside>
    </div>
  );
}
