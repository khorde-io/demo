/**
 * What an operator can do with one alarm, for a detail panel: acknowledge it
 * with an optional note, and shelve it (ISA-18.2) for a time or until it
 * returns, with a reason. Each shows only to a user whose role allows it; the
 * hub checks again. The result of either shows up on the live list.
 */

import "./alarms.css";
import { useId, useState } from "react";
import type { Alarm, ShelveStatus } from "@khorde/hmi-core";
import { useHmi, useI18n } from "../context.tsx";

/** Shelve lengths offered, in minutes. The hub's policy may allow less. */
export const SHELVE_MINUTES = [15, 60, 480] as const;

type Sending = "idle" | "busy" | "failed";

/** A note field and the Acknowledge button. */
export function AckForm({ alarm, onAcked }: { alarm: Alarm; onAcked?: () => void }) {
  const i18n = useI18n();
  const { alarms, auth } = useHmi();
  const id = useId();
  const [note, setNote] = useState("");
  const [sending, setSending] = useState<Sending>("idle");
  if (alarm.acked || !auth?.can("ackAlarm")) return null;

  const ack = async () => {
    setSending("busy");
    const ok = await (alarms?.ack(alarm.instanceId, note) ?? Promise.resolve(false)).catch(() => false);
    setSending(ok ? "idle" : "failed");
    if (ok) {
      setNote("");
      onAcked?.();
    }
  };

  return (
    <form
      className="kh-action-form"
      onSubmit={(e) => {
        e.preventDefault();
        void ack();
      }}
    >
      <label htmlFor={`${id}-note`}>{i18n.t("alarmActions.ackNote")}</label>
      <textarea id={`${id}-note`} rows={2} value={note} maxLength={1000} placeholder={i18n.t("alarmActions.ackNotePlaceholder")} onChange={(e) => setNote(e.target.value)} />
      {sending === "failed" && <p role="alert">{i18n.t("alarmActions.ackFailed")}</p>}
      <button type="submit" className="kh-btn kh-btn--primary" disabled={sending === "busy"}>
        {i18n.t("alarmActions.ack")}
      </button>
    </form>
  );
}

/** How long to shelve: one of the timed lengths, or until the alarm returns (only for an active alarm). */
type Length = { mode: "TIMED"; minutes: number } | { mode: "ONE_SHOT" };
const lengthId = (l: Length) => (l.mode === "TIMED" ? `t${l.minutes}` : "oneshot");

/** The shelve form: how long, and why. Shown to users with the shelve role. */
export function ShelveForm({ alarm, onShelved }: { alarm: Alarm; onShelved?: () => void }) {
  const i18n = useI18n();
  const { alarms, auth } = useHmi();
  const id = useId();
  const lengths: Length[] = [...SHELVE_MINUTES.map((minutes) => ({ mode: "TIMED" as const, minutes })), ...(alarm.state === "Set" ? [{ mode: "ONE_SHOT" as const }] : [])];
  const [length, setLength] = useState<string>(lengthId(lengths[0] as Length));
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<{ status: ShelveStatus | "error"; message: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!auth?.can("shelveAlarm")) return null;

  const chosen = lengths.find((l) => lengthId(l) === length) ?? (lengths[0] as Length);
  const shelve = async () => {
    if (!alarms) return;
    setBusy(true);
    const request = chosen.mode === "TIMED" ? { mode: chosen.mode, durationSeconds: chosen.minutes * 60, reason } : { mode: chosen.mode, reason };
    const r = await alarms.shelve(alarm.instanceId, request).catch(() => ({ status: "error" as const, message: null }));
    setBusy(false);
    setResult(r);
    if (r.status === "SHELVED" || r.status === "PENDING") {
      setReason("");
      onShelved?.();
    }
  };

  return (
    <form
      className="kh-action-form"
      onSubmit={(e) => {
        e.preventDefault();
        void shelve();
      }}
    >
      <fieldset className="kh-action-choice">
        <legend>{i18n.t("alarmActions.shelveFor")}</legend>
        {lengths.map((l) => (
          <label key={lengthId(l)}>
            <input type="radio" name={`${id}-length`} value={lengthId(l)} checked={length === lengthId(l)} onChange={() => setLength(lengthId(l))} />
            {l.mode === "TIMED" ? i18n.t(l.minutes < 60 ? "alarmActions.minutes" : "alarmActions.hours", { count: l.minutes < 60 ? l.minutes : l.minutes / 60 }) : i18n.t("alarmActions.untilReturn")}
          </label>
        ))}
      </fieldset>
      <label htmlFor={`${id}-reason`}>{i18n.t("alarmActions.reason")}</label>
      <textarea id={`${id}-reason`} rows={2} required value={reason} maxLength={1000} placeholder={i18n.t("alarmActions.reasonPlaceholder")} onChange={(e) => setReason(e.target.value)} />
      {result && result.status !== "SHELVED" && (
        <p role={result.status === "PENDING" ? "status" : "alert"}>
          {i18n.t(`alarmActions.shelveResult.${result.status}`)}
          {result.message && ` ${result.message}`}
        </p>
      )}
      <button type="submit" className="kh-btn" disabled={busy || reason.trim() === ""}>
        {i18n.t("alarmActions.shelve")}
      </button>
    </form>
  );
}
