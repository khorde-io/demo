/**
 * The shelved alarms (ISA-18.2): what is out of the active list, until when,
 * by whom and why, with Unshelve for users who may shelve. The hub answers a
 * query, not a subscription, so the list is read on mount, every
 * `refreshEveryMs`, whenever `refreshKey` changes and after an unshelve.
 */

import "./alarms.css";
import { useCallback, useEffect, useState } from "react";
import { loadShelvedAlarms, type ShelvedAlarm } from "@khorde/hmi-core";
import { useHmi, useI18n } from "../context.tsx";

export interface ShelvedAlarmListProps {
  /** Alarm area patterns; empty means all. */
  areas?: readonly string[];
  /** Change it to read the list again, e.g. after shelving elsewhere on the screen. */
  refreshKey?: unknown;
  refreshEveryMs?: number;
}

const TIME: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" };

type Load = { status: "loading" | "error" } | { status: "ready"; list: readonly ShelvedAlarm[] };

export function ShelvedAlarmList({ areas = [], refreshKey, refreshEveryMs = 30_000 }: ShelvedAlarmListProps) {
  const i18n = useI18n();
  const { backend, auth } = useHmi();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const areasKey = areas.join("|");
  const mayUnshelve = auth?.can("shelveAlarm") ?? false;

  // `refreshKey` is a dependency on purpose: a new key makes a new `read`, which reads again.
  const read = useCallback(() => {
    if (!backend) return Promise.resolve();
    return loadShelvedAlarms(backend, areasKey ? areasKey.split("|") : []).then(
      (list) => setLoad({ status: "ready", list }),
      () => setLoad((l) => (l.status === "ready" ? l : { status: "error" })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  }, [backend, areasKey, refreshKey]);

  useEffect(() => {
    void read();
    const timer = setInterval(() => void read(), refreshEveryMs);
    return () => clearInterval(timer);
  }, [read, refreshEveryMs]);

  const unshelve = async (a: ShelvedAlarm) => {
    setFailedKey(null);
    const r = await backend?.unshelveAlarm(a.key, a.shelve.id).catch(() => null);
    if (!r || (r.status !== "UNSHELVED" && r.status !== "PENDING" && r.status !== "NOT_SHELVED")) setFailedKey(a.key);
    await read();
  };

  const list = load.status === "ready" ? load.list : [];
  return (
    <section className="kh-alarms" aria-label={i18n.t("shelvedList.label")}>
      {load.status === "loading" && <p className="kh-empty">{i18n.t("shelvedList.loading")}</p>}
      {load.status === "error" && <p className="kh-empty">{i18n.t("shelvedList.failed")}</p>}
      {load.status === "ready" && list.length === 0 && <p className="kh-empty">{i18n.t("shelvedList.none")}</p>}
      {list.length > 0 && (
        <div className="kh-table-wrap">
          <table className="kh-table kh-table--cards" role="table">
            <thead role="rowgroup">
              <tr role="row">
                {(["area", "alarm", "state", "until", "by", "reason", "action"] as const).map((c) => (
                  <th key={c} role="columnheader" scope="col" className={`kh-col-${c}`}>
                    {i18n.t(`shelvedList.columns.${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {list.map((a) => (
                <tr key={a.key} role="row">
                  <td role="cell" className="kh-col-area">{i18n.equipmentName(a.area)}</td>
                  <td role="cell" className="kh-col-alarm">{i18n.alarmText(a)}</td>
                  <td role="cell" className="kh-col-state">
                    {i18n.t(`alarm.state.${a.state}`)}
                    {!a.originOnline && ` · ${i18n.t("alarm.lastKnown")}`}
                  </td>
                  <td role="cell" className="kh-col-until kh-num" data-label={i18n.t("shelvedList.columns.until")}>
                    {a.shelve.mode === "ONE_SHOT" ? i18n.t("shelvedList.untilReturn", { time: i18n.formatDateTime(a.shelve.until, TIME) }) : i18n.formatDateTime(a.shelve.until, TIME)}
                  </td>
                  <td role="cell" className="kh-col-by" data-label={i18n.t("shelvedList.columns.by")}>{a.shelve.shelvedBy}</td>
                  <td role="cell" className="kh-col-note" data-label={i18n.t("shelvedList.columns.reason")}>{a.shelve.reason}</td>
                  <td role="cell" className="kh-col-action">
                    {mayUnshelve && (
                      <button type="button" className="kh-btn kh-btn--sm" onClick={() => void unshelve(a)}>
                        {i18n.t("shelvedList.unshelve")}
                        <span className="kh-sr-only"> {i18n.alarmText(a)}</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {failedKey && (
        <p className="kh-empty" role="alert">
          {i18n.t("shelvedList.unshelveFailed")}
        </p>
      )}
    </section>
  );
}
