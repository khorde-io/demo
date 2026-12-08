/** Converts raw GraphQL payloads into HMI model types. */

import type { ActiveAlarmChange } from "../backend.ts";
import {
  PRIORITY_BY_SEVERITY,
  pointId,
  type Alarm,
  type AlarmJournalEntry,
  type AlarmJournalKind,
  type AlarmSeverity,
  type AlarmShelve,
  type AlarmState,
  type Connectivity,
  type Heartbeat,
  type JournalCategory,
  type Measurement,
  type MeasurementType,
  type Note,
  type PointRawValue,
  type Quality,
  type RequestState,
  type RequestUpdate,
  type ShelvedAlarm,
  type ShelveMode,
  type UnshelveCause,
} from "../model.ts";

export interface RawMeasurement {
  name: string;
  equipment: string;
  timestamp: string;
  type: MeasurementType;
  value: unknown;
  quality: string;
}

type RawAckStatus = "NOT_ACK" | "ACK" | "ACK_PENDING";

export interface RawAlarm {
  key: string;
  origin: string;
  name: string;
  area: string;
  condition: string;
  instanceId: string;
  state: AlarmState;
  severity: AlarmSeverity;
  value: number;
  setAt: string;
  stateAt: string;
  ack: RawAckStatus;
  ackedAt: string | null;
  ackedBy: string | null;
  ackNote: string | null;
  originOnline: boolean;
  shelve: RawShelve | null;
}

export interface RawShelve {
  id: string;
  mode: ShelveMode;
  until: string;
  shelvedAt: string;
  shelvedBy: string;
  reason: string;
}

export interface RawShelvedAlarm {
  key: string;
  origin: string;
  name: string;
  area: string;
  condition: string;
  state: AlarmState;
  originOnline: boolean;
  shelve: RawShelve;
}

export interface RawNote {
  id: string;
  equipment: string;
  measurement: string | null;
  body: string;
  createdBy: { id: string; name: string };
  createdAt: string;
  updatedBy: { id: string; name: string };
  updatedAt: string;
  deletedAt: string | null;
}

export interface RawAlarmChange {
  kind: "UPSERT" | "REMOVE" | "SYNCED";
  instanceId: string | null;
  alarm: RawAlarm | null;
}

/** The event journal's kinds, what the HMI calls each, and the category it belongs to (none for `GAP`). */
export const JOURNAL_KINDS = {
  ALARM_SET: ["SET", "alarm"],
  ALARM_RESET: ["RESET", "alarm"],
  ALARM_EVENT: ["EVENT", "alarm"],
  ALARM_ACK: ["ACK", "alarm"],
  ALARM_SHELVE: ["SHELVE", "alarm"],
  ALARM_UNSHELVE: ["UNSHELVE", "alarm"],
  COMMAND_ISSUED: ["COMMAND", "command"],
  GAP: ["GAP", null],
} as const satisfies Record<string, readonly [AlarmJournalKind, JournalCategory | null]>;

export type RawJournalKind = keyof typeof JOURNAL_KINDS;

/** The kinds to ask the hub for: those of these categories, and `GAP` always. */
export function journalKinds(categories: readonly JournalCategory[] = []): RawJournalKind[] {
  return (Object.keys(JOURNAL_KINDS) as RawJournalKind[]).filter((k) => {
    const category = JOURNAL_KINDS[k][1];
    return category === null || categories.length === 0 || categories.includes(category);
  });
}

/** An event journal row. Only an alarm row has the alarm fields, only a command row the command's. */
export interface RawJournalEntry {
  timestamp: string;
  kind: RawJournalKind;
  origin: string;
  name: string;
  id: string;
  actorDisplay?: string | null;
  note?: string | null;
  area?: string;
  condition?: string;
  state?: AlarmState | null;
  value?: number | null;
  severity?: AlarmSeverity | null;
  ack?: RawAckStatus;
  ackedAt?: string | null;
  ackedBy?: string | null;
  shelveMode?: ShelveMode | null;
  shelvedUntil?: string | null;
  unshelveCause?: UnshelveCause | null;
  agent?: string;
  equipment?: string;
  commandValue?: number | null;
  interlockBypassed?: boolean;
}

export interface RawRequestUpdate {
  id: string;
  name: string;
  state: RequestState;
  msg: string;
  timestamp: string;
  actorId: string | null;
  actorDisplay: string | null;
}

export interface RawHeartbeat {
  agent?: string;
  site?: string;
  status: Connectivity;
  lastSeenAt: string | null;
}

/** Khorde sends `good` or `bad`; anything else is treated as bad. */
export function toQuality(raw: string): Quality {
  return raw.trim().toLowerCase() === "good" ? "good" : "bad";
}

export function toDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function toValue(raw: unknown): PointRawValue {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number" || typeof raw === "boolean" || typeof raw === "string") return raw;
  return JSON.stringify(raw);
}

export function toMeasurement(raw: RawMeasurement): Measurement {
  return {
    id: pointId(raw.equipment, raw.name),
    equipment: raw.equipment,
    name: raw.name,
    type: raw.type,
    value: toValue(raw.value),
    quality: toQuality(raw.quality),
    timestamp: toDate(raw.timestamp) ?? new Date(0),
  };
}

export function toAlarm(raw: RawAlarm): Alarm {
  return {
    key: raw.key,
    instanceId: raw.instanceId,
    origin: raw.origin,
    name: raw.name,
    area: raw.area,
    condition: raw.condition,
    state: raw.state,
    severity: raw.severity,
    priority: PRIORITY_BY_SEVERITY[raw.severity] ?? 3,
    value: raw.value,
    setAt: toDate(raw.setAt) ?? new Date(0),
    stateAt: toDate(raw.stateAt) ?? new Date(0),
    // A pending ack is an operator's ack: it just hasn't reached the owner site yet.
    acked: raw.ack !== "NOT_ACK",
    ackPending: raw.ack === "ACK_PENDING",
    ackedAt: toDate(raw.ackedAt),
    ackedBy: raw.ackedBy,
    ackNote: raw.ackNote,
    originOnline: raw.originOnline,
    shelve: raw.shelve ? toShelve(raw.shelve) : null,
  };
}

export function toShelve(raw: RawShelve): AlarmShelve {
  return {
    id: raw.id,
    mode: raw.mode,
    until: toDate(raw.until) ?? new Date(0),
    shelvedAt: toDate(raw.shelvedAt) ?? new Date(0),
    shelvedBy: raw.shelvedBy,
    reason: raw.reason,
  };
}

export function toShelvedAlarm(raw: RawShelvedAlarm): ShelvedAlarm {
  return { ...raw, shelve: toShelve(raw.shelve) };
}

export function toNote(raw: RawNote): Note {
  return {
    ...raw,
    createdAt: toDate(raw.createdAt) ?? new Date(0),
    updatedAt: toDate(raw.updatedAt) ?? new Date(0),
    deletedAt: toDate(raw.deletedAt),
  };
}

/** Null for a change that lacks what its kind promises. */
export function toAlarmChange(raw: RawAlarmChange): ActiveAlarmChange | null {
  if (raw.kind === "SYNCED") return { kind: "synced" };
  if (raw.kind === "UPSERT") return raw.alarm ? { kind: "upsert", alarm: toAlarm(raw.alarm) } : null;
  return raw.instanceId ? { kind: "remove", instanceId: raw.instanceId } : null;
}

export function toJournalEntry(raw: RawJournalEntry): AlarmJournalEntry {
  return {
    timestamp: toDate(raw.timestamp) ?? new Date(0),
    kind: JOURNAL_KINDS[raw.kind][0],
    origin: raw.origin,
    name: raw.name,
    // A command's equipment stands in for the area, so area filters apply to commands too.
    area: raw.area ?? raw.equipment ?? "",
    condition: raw.condition ?? "",
    instanceId: raw.id,
    state: raw.state ?? null,
    severity: raw.severity ?? null,
    priority: raw.severity ? (PRIORITY_BY_SEVERITY[raw.severity] ?? 3) : null,
    value: raw.value ?? raw.commandValue ?? null,
    acked: raw.ack !== undefined && raw.ack !== "NOT_ACK",
    ackedAt: toDate(raw.ackedAt ?? null),
    ackedBy: raw.ackedBy ?? null,
    actor: raw.actorDisplay ?? null,
    note: raw.note ?? null,
    shelveMode: raw.shelveMode ?? null,
    shelvedUntil: toDate(raw.shelvedUntil ?? null),
    unshelveCause: raw.unshelveCause ?? null,
    command:
      raw.agent !== undefined && raw.equipment !== undefined
        ? { agent: raw.agent, equipment: raw.equipment, value: raw.commandValue ?? null, interlockBypassed: raw.interlockBypassed ?? false }
        : null,
  };
}

export function toRequestUpdate(raw: RawRequestUpdate): RequestUpdate {
  return { ...raw, timestamp: toDate(raw.timestamp) ?? new Date(0) };
}

export function toHeartbeat(raw: RawHeartbeat): Heartbeat {
  return { id: raw.agent ?? raw.site ?? "", status: raw.status, lastSeenAt: toDate(raw.lastSeenAt) };
}
