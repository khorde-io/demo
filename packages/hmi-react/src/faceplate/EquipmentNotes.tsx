/**
 * Notes on a piece of equipment, for a faceplate tab: what operators want the
 * next shift to know ("oil sample due", "fan 2 noisy"). Read when the tab
 * opens, newest first. Operators add, edit and delete them; the hub checks the
 * role again and records who did what. `onChange` follows each change, so a
 * screen can redraw its note badges (see `useNoteCounts`).
 */

import "../alarms/alarms.css";
import "./faceplate.css";
import { useCallback, useEffect, useId, useState } from "react";
import { NOTE_MAX_CHARS, type Note } from "@khorde/hmi-core";
import { useHmi, useI18n } from "../context.tsx";

type Load = { status: "loading" | "error" } | { status: "ready"; notes: readonly Note[] };

const STAMP: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" };

/** A text box with Save and, when editing, Cancel. */
function NoteEditor({ initial, label, onSave, onCancel }: { initial: string; label: string; onSave: (body: string) => Promise<boolean>; onCancel?: () => void }) {
  const i18n = useI18n();
  const id = useId();
  const [body, setBody] = useState(initial);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const ok = await onSave(body);
    setBusy(false);
    if (ok && !onCancel) setBody("");
  };
  return (
    <form
      className="kh-note-editor"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <label htmlFor={`${id}-body`}>{label}</label>
      <textarea id={`${id}-body`} rows={3} value={body} maxLength={NOTE_MAX_CHARS} onChange={(e) => setBody(e.target.value)} />
      <div className="kh-note-buttons">
        <button type="submit" className="kh-btn kh-btn--sm" disabled={busy || body.trim() === "" || body === initial}>
          {i18n.t("notes.save")}
        </button>
        {onCancel && (
          <button type="button" className="kh-btn kh-btn--sm" onClick={onCancel}>
            {i18n.t("notes.cancel")}
          </button>
        )}
      </div>
    </form>
  );
}

export function EquipmentNotes({ equipment, onChange }: { equipment: string; onChange?: () => void }) {
  const i18n = useI18n();
  const { backend, auth } = useHmi();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [editing, setEditing] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const mayWrite = auth?.can("writeNotes") ?? false;

  const read = useCallback(() => {
    if (!backend) return;
    backend.notes(equipment).then(
      (notes) => setLoad({ status: "ready", notes }),
      () => setLoad({ status: "error" }),
    );
  }, [backend, equipment]);
  useEffect(read, [read]);

  /** Runs a change, then reads the list again; says so if the hub refused it. */
  const change = async (run: () => Promise<unknown>) => {
    setFailed(false);
    try {
      await run();
      setEditing(null);
      read();
      onChange?.();
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  };

  const notes = load.status === "ready" ? load.notes : [];
  const name = i18n.equipmentName(equipment);
  return (
    <section className="kh-notes" aria-label={i18n.t("notes.label", { equipment: name })}>
      {mayWrite && backend && <NoteEditor initial="" label={i18n.t("notes.add")} onSave={(body) => change(() => backend.createNote(equipment, body))} />}
      {failed && (
        <p className="kh-notes-msg" role="alert">
          {i18n.t("notes.failed")}
        </p>
      )}
      {load.status === "loading" && <p className="kh-notes-msg">{i18n.t("notes.loading")}</p>}
      {load.status === "error" && <p className="kh-notes-msg">{i18n.t("notes.readFailed")}</p>}
      {load.status === "ready" && notes.length === 0 && <p className="kh-notes-msg">{i18n.t("notes.none", { equipment: name })}</p>}
      {notes.length > 0 && (
        <ul className="kh-notes-list">
          {notes.map((n) => (
            <li key={n.id} className="kh-note">
              {editing === n.id && backend ? (
                <NoteEditor initial={n.body} label={i18n.t("notes.edit")} onSave={(body) => change(() => backend.updateNote(n.id, body))} onCancel={() => setEditing(null)} />
              ) : (
                <>
                  <p className="kh-note-body">{n.body}</p>
                  <p className="kh-note-meta">
                    {i18n.t("notes.by", { actor: n.createdBy.name, time: i18n.formatDateTime(n.createdAt, STAMP) })}
                    {n.updatedAt.getTime() !== n.createdAt.getTime() && ` · ${i18n.t("notes.edited", { actor: n.updatedBy.name, time: i18n.formatDateTime(n.updatedAt, STAMP) })}`}
                  </p>
                  {mayWrite && backend && (
                    <div className="kh-note-buttons">
                      <button type="button" className="kh-btn kh-btn--sm" onClick={() => setEditing(n.id)}>
                        {i18n.t("notes.editButton")}
                      </button>
                      <button type="button" className="kh-btn kh-btn--sm" onClick={() => void change(() => backend.deleteNote(n.id))}>
                        {i18n.t("notes.delete")}
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
