/**
 * The HMI's view of Khorde data. The API speaks strings and JSON; these are the
 * normalized types the rest of the library works with.
 */

/** A point is identified by `equipment::name` (the agent-config form). */
export type PointId = `${string}::${string}`;

export interface PointKey {
  equipment: string;
  name: string;
}

export function pointId(equipment: string, name: string): PointId {
  return `${equipment}::${name}`;
}

export function parsePointId(id: string): PointKey {
  const at = id.lastIndexOf("::");
  if (at <= 0 || at === id.length - 2) throw new Error(`Not a point id (equipment::name): ${id}`);
  return { equipment: id.slice(0, at), name: id.slice(at + 2) };
}

/** Subscriptions and history address points as dotted paths: `equipment.name`. */
export function pointPath(id: PointId | PointKey): string {
  const key = typeof id === "string" ? parsePointId(id) : id;
  return `${key.equipment}.${key.name}`;
}

export type Quality = "good" | "bad";
export type MeasurementType = "discrete" | "analogical";
export type PointRawValue = number | boolean | string | null;

/** One measurement as delivered by a subscription or a history query. */
export interface Measurement {
  id: PointId;
  equipment: string;
  name: string;
  type: MeasurementType;
  value: PointRawValue;
  quality: Quality;
  timestamp: Date;
}

/** What a screen shows for a point right now. */
export interface PointValue {
  id: PointId;
  /** null until the first value arrives. */
  value: PointRawValue;
  type: MeasurementType | null;
  quality: Quality;
  timestamp: Date | null;
  /** True while the value cannot be trusted to be current (link or agent down). */
  stale: boolean;
}

export type AlarmState = "Set" | "Reset" | "Event";
export type AlarmSeverity = "high" | "medium" | "low";
export type AlarmPriority = 1 | 2 | 3;

export const PRIORITY_BY_SEVERITY: Record<AlarmSeverity, AlarmPriority> = { high: 1, medium: 2, low: 3 };

/** An alarm instance in the active summary, as the hub keeps it. */
export interface Alarm {
  /** Identifies the subcondition; acknowledging needs it along with `instanceId`. */
  key: string;
  instanceId: string;
  /** The deployment that owns the alarm: a site, or this hub. */
  origin: string;
  name: string;
  area: string;
  condition: string;
  state: AlarmState;
  severity: AlarmSeverity;
  priority: AlarmPriority;
  value: number;
  /** When this occurrence started. */
  setAt: Date;
  /** When the state last changed. */
  stateAt: Date;
  acked: boolean;
  /** Acknowledged on the hub and on its way to an owner site that is out of reach. */
  ackPending: boolean;
  ackedAt: Date | null;
  ackedBy: string | null;
  /** What the operator wrote when acknowledging, if anything. */
  ackNote: string | null;
  /** False when the owner is out of reach: this is its last known state. */
  originOnline: boolean;
  /** Set while the alarm is shelved. Shelved alarms leave the active list. */
  shelve: AlarmShelve | null;
}

export type AckStatus = "ACKED" | "ALREADY_ACKED" | "PENDING" | "NOT_FOUND";

/** `TIMED` ends at a fixed time; `ONE_SHOT` when the alarm returns to normal (or at the longest time allowed). */
export type ShelveMode = "TIMED" | "ONE_SHOT";

/** A shelve (ISA-18.2): the alarm is still evaluated and journaled, but out of the active list until it ends. */
export interface AlarmShelve {
  /** Pass it to `unshelveAlarm` to end this shelve only. */
  id: string;
  mode: ShelveMode;
  /** When it ends at the latest. */
  until: Date;
  shelvedAt: Date;
  shelvedBy: string;
  reason: string;
}

/** An alarm subcondition that is shelved, whether it is active or not. */
export interface ShelvedAlarm {
  key: string;
  origin: string;
  name: string;
  area: string;
  condition: string;
  state: AlarmState;
  shelve: AlarmShelve;
  originOnline: boolean;
}

/** `PENDING`: queued for an owner site out of reach. `NOT_ALLOWED`: the alarm's shelving policy refuses it. */
export type ShelveStatus = "SHELVED" | "UNSHELVED" | "NOT_SHELVED" | "PENDING" | "NOT_ALLOWED" | "NOT_FOUND";

export interface ShelveResult {
  status: ShelveStatus;
  /** Why, on `NOT_ALLOWED`. */
  message: string | null;
}

export type UnshelveCause = "OPERATOR" | "EXPIRED" | "ONE_SHOT";

/**
 * What a journal row records. Alarm changes, then `COMMAND` (an operator sent
 * a command) and `GAP` (events were lost during an outage; its alarm fields
 * are empty).
 */
export type AlarmJournalKind = "SET" | "RESET" | "EVENT" | "ACK" | "SHELVE" | "UNSHELVE" | "COMMAND" | "GAP";

/** Rows of the journal to read: alarm changes, commands, or both. `GAP` rows always come. */
export type JournalCategory = "alarm" | "command";

/** The command a `COMMAND` row records. */
export interface JournalCommand {
  agent: string;
  equipment: string;
  /** For an analogical command; null for a discrete one. */
  value: number | null;
  interlockBypassed: boolean;
}

/**
 * One row of the event journal, as it was at that moment: an alarm change, a
 * command or a gap. A `COMMAND` row has the command's name and its equipment
 * as `area`, so the same filters apply; its alarm fields are empty.
 */
export interface AlarmJournalEntry {
  timestamp: Date;
  kind: AlarmJournalKind;
  origin: string;
  name: string;
  area: string;
  condition: string;
  /** The alarm instance, or the command's request id. */
  instanceId: string;
  state: AlarmState | null;
  severity: AlarmSeverity | null;
  priority: AlarmPriority | null;
  value: number | null;
  acked: boolean;
  ackedAt: Date | null;
  ackedBy: string | null;
  /** Who caused the row: who acknowledged, shelved, unshelved or sent the command. */
  actor: string | null;
  /** The operator's note: with an ack or unshelve, the reason for a shelve, a command's annotation. */
  note: string | null;
  /** How a shelve ends and when, on `SHELVE` and `UNSHELVE` rows. */
  shelveMode: ShelveMode | null;
  shelvedUntil: Date | null;
  /** Why a shelve ended, on an `UNSHELVE` row. */
  unshelveCause: UnshelveCause | null;
  command: JournalCommand | null;
}

/** Who wrote or changed a note. */
export interface NoteAuthor {
  id: string;
  name: string;
}

/** A note on a piece of equipment (or one of its measurements), kept by the hub. */
export interface Note {
  id: string;
  equipment: string;
  measurement: string | null;
  body: string;
  createdBy: NoteAuthor;
  createdAt: Date;
  updatedBy: NoteAuthor;
  updatedAt: Date;
  deletedAt: Date | null;
}

/** The hub's limit on a note's length, in characters. */
export const NOTE_MAX_CHARS = 4000;

export interface CommandKey {
  agent: string;
  equipment: string;
  name: string;
}

export type RequestState =
  | "FORWARDED_TO_AGENT"
  | "FORWARDED_TO_AGENT_INTERLOCK_BYPASSED"
  | "AGENT_RECEIVED"
  | "AGENT_SENT"
  | "REQUEST_SUCCESS"
  | "REQUEST_TIMEOUT"
  | "REQUEST_ERROR";

export const FINAL_REQUEST_STATES: ReadonlySet<RequestState> = new Set(["REQUEST_SUCCESS", "REQUEST_TIMEOUT", "REQUEST_ERROR"]);

export interface RequestUpdate {
  id: string;
  name: string;
  state: RequestState;
  msg: string;
  timestamp: Date;
  actorId: string | null;
  actorDisplay: string | null;
}

export type InterlockOutcome = "PERMIT" | "BLOCK";
export type NodeState = "PERMIT" | "BLOCK" | "BAD_QUALITY";

export interface InterlockState extends CommandKey {
  hasInterlock: boolean;
  outcome: InterlockOutcome;
}

export interface InterlockDetail extends InterlockState {
  key: string | null;
  description: string | null;
  /** The interlock expression as configured (see `interlocks.ts`). */
  graph: unknown;
  nodeStates: { path: string; state: NodeState }[];
}

export type Connectivity = "online" | "offline" | "unknown";

export interface Heartbeat {
  /** Agent name or site name. */
  id: string;
  status: Connectivity;
  lastSeenAt: Date | null;
}

export interface RegisteredMeasurement extends PointKey {
  agent: string;
  type: MeasurementType;
}

export type RegisteredCommand = CommandKey;
