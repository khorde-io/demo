/**
 * The operations the HMI needs from Khorde, in HMI types. The GraphQL backend
 * implements it against the real API; the mock backend implements it in memory.
 * Every store in this library talks only to this interface.
 */

import type { ConnectionState, Sink } from "./graphql/transport.ts";
import type {
  AckStatus,
  Alarm,
  AlarmJournalEntry,
  CommandKey,
  Heartbeat,
  InterlockDetail,
  InterlockState,
  JournalCategory,
  Measurement,
  MeasurementType,
  Note,
  RegisteredCommand,
  RegisteredMeasurement,
  RequestUpdate,
  ShelvedAlarm,
  ShelveMode,
  ShelveResult,
} from "./model.ts";
import type { Page, PageRequest } from "./pages.ts";
import type { Readable, Unsubscribe } from "./store.ts";

export type { ConnectionState, Sink };

export interface TimeRange {
  from?: Date;
  to?: Date;
}

export type HistoryOrder = "asc" | "desc";

/** One page of a time range, ordered by timestamp (default `asc`). */
export interface RangePageQuery extends TimeRange, PageRequest {
  order?: HistoryOrder;
}

/** One page of the event journal. The hub reads only the asked categories; without any, all of them. */
export interface JournalQuery extends RangePageQuery {
  categories?: readonly JournalCategory[];
}

export interface ShelveRequest {
  mode: ShelveMode;
  /** For a `TIMED` shelve. */
  durationSeconds?: number;
  /** Required, and journaled. */
  reason: string;
}

export interface HistoryQuery extends RangePageQuery {
  /** `equipment.name` paths; `*` matches one segment, a trailing `>` one or more. */
  paths: readonly string[];
}

export interface CommandRequest {
  /** Set for analogical commands, omitted for discrete ones. */
  value?: number;
  bypassInterlock: boolean;
}

export type HeartbeatKind = "agent" | "site";

/** One change of the active alarm summary. `synced`: everything active at the start has been sent. */
export type ActiveAlarmChange =
  | { kind: "upsert"; alarm: Alarm }
  | { kind: "remove"; instanceId: string }
  | { kind: "synced" };

export interface ScadaBackend {
  /** State of the live link (the subscription socket for the real backend). */
  readonly connection: Readable<ConnectionState>;

  /** Sends the cached current value of every matching point, then every change. */
  subscribeMeasurements(paths: readonly string[], sink: Sink<Measurement>): Unsubscribe;
  subscribeMeasurementsByTag(tag: string, sink: Sink<Measurement>): Unsubscribe;
  history(type: MeasurementType, query: HistoryQuery): Promise<Page<Measurement>>;

  /** Sends every active alarm, then `synced`, then every change; again after a reconnect. */
  subscribeActiveAlarms(areas: readonly string[], sink: Sink<ActiveAlarmChange>): Unsubscribe;
  /** Every journal row in the range (alarm changes, commands, gaps), ordered by timestamp, then id. */
  alarmJournal(query: JournalQuery): Promise<Page<AlarmJournalEntry>>;
  /** The result of the ack shows up on `subscribeActiveAlarms`. */
  ackAlarm(key: string, instanceId: string, note?: string): Promise<AckStatus>;
  /** Takes the alarm out of the active list until the shelve ends; shelving again replaces the shelve. */
  shelveAlarm(key: string, request: ShelveRequest): Promise<ShelveResult>;
  /** Ends the shelve; with `shelveId`, only that one, not one placed since. */
  unshelveAlarm(key: string, shelveId?: string, note?: string): Promise<ShelveResult>;
  shelvedAlarms(areas: readonly string[]): Promise<ShelvedAlarm[]>;

  /** The notes on a piece of equipment, newest first; with `measurement`, only those about it. */
  notes(equipment: string, measurement?: string): Promise<Note[]>;
  /**
   * How many notes each piece of equipment the patterns match has (`*` one
   * segment, a trailing `>` the rest). Equipment with none is left out.
   */
  noteCounts(equipment: readonly string[]): Promise<Map<string, number>>;
  createNote(equipment: string, body: string, measurement?: string): Promise<Note>;
  updateNote(id: string, body: string): Promise<Note>;
  deleteNote(id: string): Promise<Note>;

  /** Returns the request id to follow with `requestUpdates`. */
  sendCommand(key: CommandKey, request: CommandRequest): Promise<string>;
  requestUpdates(requestId: string): Promise<RequestUpdate[]>;
  interlockStates(keys: readonly CommandKey[]): Promise<InterlockState[]>;
  interlockDetail(key: CommandKey): Promise<InterlockDetail>;

  heartbeats(kind: HeartbeatKind, ids: readonly string[]): Promise<Heartbeat[]>;
  subscribeHeartbeats(kind: HeartbeatKind, ids: readonly string[], sink: Sink<Heartbeat>): Unsubscribe;

  registeredMeasurements(agents?: readonly string[]): Promise<RegisteredMeasurement[]>;
  registeredCommands(agents?: readonly string[]): Promise<RegisteredCommand[]>;
}
