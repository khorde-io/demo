import "./widgets.css";
import type { AlarmPriority } from "@khorde/hmi-core";
import { useI18n } from "../context.tsx";
import { NoteBadge } from "../symbols/parts.tsx";
import type { AlarmIndication } from "../symbols/types.ts";
import type { TurbineState } from "../symbols/wind.tsx";
import { AlarmIndicator } from "./widgets.tsx";

export interface TurbineTileProps {
  name: string;
  state: TurbineState;
  /** Active power in kW; null when unknown. */
  powerKw: number | null;
  ratedKw: number;
  /** Curtailment setpoint in kW, shown while below rated. */
  setpointKw?: number | null;
  alarm?: { priority: AlarmPriority; indication: AlarmIndication } | null;
  /** Shows the note badge: the turbine has notes for the next shift. */
  hasNotes?: boolean;
  onActivate?: () => void;
}

/**
 * One turbine in the fleet overview. The surface tells the state: solid when
 * producing, outline when stopped, dashed when silent, an alarm-coloured
 * border only for a fault with an alarm. A grey page beside the name says it has notes.
 */
export function TurbineTile({ name, state, powerKw, ratedKw, setpointKw, alarm, hasNotes, onActivate }: TurbineTileProps) {
  const i18n = useI18n();
  const mw = powerKw === null || state === "unknown" ? null : powerKw / 1000;
  const power = mw === null ? "?" : i18n.formatNumber(mw, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const stateText = i18n.t(`symbol.turbine.${state}`);
  const curtailed = setpointKw !== undefined && setpointKw !== null && setpointKw < ratedKw;
  const cls = [`kh-tile`, `kh-tile--${state}`, alarm ? `kh-tile--alarm kh-tile--p${alarm.priority}` : ""].join(" ");
  const setpointText = curtailed ? i18n.t("tile.setpoint", { value: i18n.formatNumber(setpointKw / 1000, { maximumFractionDigits: 2 }) }) : null;
  // The accessible name is the visible text (plus hidden separators and the
  // setpoint), so it matches what a speech-input user reads on the tile.
  const body = (
    <>
      <span className="kh-tile-top">
        <span className="kh-tile-name">
          {name}
          {hasNotes && (
            <>
              <svg className="kh-tile-note" width={14} height={16} viewBox="0 0 14 16" aria-hidden="true">
                <NoteBadge />
              </svg>
              <span className="kh-sr-only">, {i18n.t("symbol.hasNotes")}</span>
            </>
          )}
        </span>
        <span className="kh-sr-only">, </span>
        {alarm && <AlarmIndicator priority={alarm.priority} indication={alarm.indication} size={18} />}
      </span>
      <span className="kh-tile-state">
        {stateText}
        {curtailed && <span aria-hidden="true"> ▾</span>}
      </span>
      <span className="kh-sr-only">, </span>
      <span className="kh-tile-power">
        {mw === null ? (
          <>
            <span className="kh-tile-num" aria-hidden="true">
              ?
            </span>
            <span className="kh-sr-only">{i18n.t("value.noValue")}</span>
          </>
        ) : (
          <span className="kh-tile-num">{power}</span>
        )}{" "}
        <span className="kh-tile-unit" {...(mw === null ? { "aria-hidden": true } : {})}>
          MW
        </span>
      </span>
      {setpointText && <span className="kh-sr-only">, {setpointText}</span>}
      <span className="kh-tile-bar" aria-hidden="true">
        {mw !== null && <span className="kh-tile-fill" style={{ width: `${Math.max(0, Math.min(100, ((powerKw ?? 0) / ratedKw) * 100))}%` }} />}
        {curtailed && <span className="kh-tile-sp" style={{ left: `${(setpointKw / ratedKw) * 100}%` }} />}
      </span>
    </>
  );
  return onActivate ? (
    <button type="button" className={cls} onClick={onActivate}>
      {body}
    </button>
  ) : (
    <div className={cls} role="group" aria-label={`${name}${hasNotes ? `, ${i18n.t("symbol.hasNotes")}` : ""}, ${stateText}`}>
      {body}
    </div>
  );
}
