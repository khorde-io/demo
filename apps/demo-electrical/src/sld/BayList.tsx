/**
 * The substation for a small display: every bay and transformer as one row,
 * under the bus it belongs to, with its switch positions and main values. A
 * row opens the faceplate. Rows keep their place whatever the state, so an
 * operator finds a bay by where it is; alarms are marked, not moved to the top.
 */

import { pointId, sides, type Energized, type PointId } from "@khorde/hmi-core";
import type { Bay } from "@khorde/demo-plant";
import {
  AlarmIndicator,
  AnalogValue,
  BoundBreaker,
  BoundDisconnector,
  BoundEarthingSwitch,
  NoteBadge,
  SymbolSvg,
  Transformer2W,
  useEnergization,
  useI18n,
  usePoint,
} from "@khorde/hmi-react";
import type { ReactNode } from "react";
import { bayById, plant, turbineRange } from "../plant.ts";
import { useEquipmentAlarms } from "../useEquipmentAlarm.ts";
import { network, out } from "./topology.ts";

const POINTS = new Set<PointId>(plant.points.map((p) => pointId(p.equipment, p.name)));
const DECIMALS = { p_mw: 1, i_a: 0, v_kv: 1, oil_temp: 0 } as const;

function Value({ equipment, name }: { equipment: string; name: keyof typeof DECIMALS }) {
  const i18n = useI18n();
  const id = pointId(equipment, name);
  const v = usePoint(id);
  const unit = i18n.unit(id);
  return (
    <AnalogValue
      value={typeof v?.value === "number" ? v.value : null}
      decimals={DECIMALS[name]}
      quality={v?.quality ?? "good"}
      stale={v?.stale ?? false}
      size="sm"
      {...(unit ? { unit } : {})}
    />
  );
}

/** A switching device with its short name ("CB", "DS A") under it. */
function Device({ device, energized }: { device: string; energized: (node: string) => Energized }) {
  const i18n = useI18n();
  const short = device.slice(device.lastIndexOf(".") + 1);
  const ends = sides(network, device);
  const common = { pos: pointId(device, "pos"), label: i18n.equipmentName(device), ...(ends ? { liveIn: energized(ends[0]), liveOut: energized(ends[1]) } : {}) };
  return (
    <span className="bay-device">
      <SymbolSvg width={34} height={42}>
        {short === "cb" ? (
          <BoundBreaker {...common} remoteLocal={pointId(device, "remote_local")} scale={0.62} />
        ) : short === "es" ? (
          <BoundEarthingSwitch pos={common.pos} label={common.label} scale={0.62} />
        ) : (
          <BoundDisconnector {...common} scale={0.62} />
        )}
      </SymbolSvg>
      <span aria-hidden="true">{i18n.t(`app.substation.device.${short}`)}</span>
    </span>
  );
}

function Row({ id, detail, hasNotes, alarm, symbols, values, onOpen }: { id: string; detail?: string; hasNotes: boolean; alarm: ReturnType<ReturnType<typeof useEquipmentAlarms>>; symbols: ReactNode; values: ReactNode; onOpen: (equipment: string) => void }) {
  const i18n = useI18n();
  return (
    <li>
      <button type="button" className="bay-row" onClick={() => onOpen(id)}>
        <span className="bay-name">
          <strong>{i18n.equipmentName(id)}</strong>
          {detail && <span className="label">{detail}</span>}
          {(alarm || hasNotes) && (
            <span className="bay-marks">
              {alarm && <AlarmIndicator priority={alarm.priority} indication={alarm.indication} size={24} />}
              {hasNotes && (
                <>
                  <svg width={16} height={18} viewBox="-1 -1 16 18" aria-hidden="true">
                    <NoteBadge />
                  </svg>
                  <span className="kh-sr-only">{i18n.t("symbol.hasNotes")}</span>
                </>
              )}
            </span>
          )}
        </span>
        <span className="bay-symbols">{symbols}</span>
        <span className="bay-values">{values}</span>
      </button>
    </li>
  );
}

function Tap({ equipment }: { equipment: string }) {
  const i18n = useI18n();
  const tap = usePoint(pointId(equipment, "tap"));
  return <span className="label">{i18n.t("symbol.tap", { tap: tap?.quality === "good" && typeof tap.value === "number" ? tap.value : "?" })}</span>;
}

export function BayList({ onOpen, hasNotes }: { onOpen: (equipment: string) => void; hasNotes: (equipment: string) => boolean }) {
  const i18n = useI18n();
  const energized = useEnergization(network);
  const alarm = useEquipmentAlarms();

  const bayRow = (bay: Bay) => {
    const devices = [bay.cb, bay.ds, bay.dsB, bay.es].filter((d) => d !== undefined);
    return (
      <Row
        key={bay.id}
        id={bay.id}
        {...(bay.kind === "feeder" ? { detail: turbineRange(bay.id) } : {})}
        alarm={alarm(bay.id)}
        hasNotes={[bay.id, ...devices].some(hasNotes)}
        symbols={devices.map((d) => <Device key={d} device={d} energized={energized} />)}
        values={(["p_mw", "i_a"] as const).filter((n) => POINTS.has(pointId(bay.id, n))).map((n) => <Value key={n} equipment={bay.id} name={n} />)}
        onOpen={onOpen}
      />
    );
  };

  const buses = plant.buses.map((bus) => (
    <section key={bus.id} className="page-panel bay-group" aria-labelledby={`bays-${bus.id}`}>
      <div className="bay-group-head">
        <h2 id={`bays-${bus.id}`} className="eyebrow">
          {i18n.equipmentName(bus.id)}
        </h2>
        <Value equipment={bus.id} name="v_kv" />
      </div>
      <ul>{plant.bays.filter((b) => b.bus === bus.bus).map(bayRow)}</ul>
    </section>
  ));

  const transformers = (
    <section key="transformers" className="page-panel bay-group" aria-labelledby="bays-transformers">
      <h2 id="bays-transformers" className="eyebrow">
        {i18n.t("app.substation.transformers")}
      </h2>
      <ul>
        {plant.transformers.map((tr) => (
          <Row
            key={tr.id}
            id={tr.id}
            alarm={alarm(tr.id)}
            hasNotes={hasNotes(tr.id)}
            symbols={
              <SymbolSvg width={44} height={58}>
                <Transformer2W scale={0.6} label={i18n.equipmentName(tr.id)} hvLive={energized(out(bayById.get(tr.hvBay) as Bay))} lvLive={energized(out(bayById.get(tr.lvBay) as Bay))} />
              </SymbolSvg>
            }
            values={
              <>
                <Value equipment={tr.id} name="oil_temp" />
                <Tap equipment={tr.id} />
              </>
            }
            onOpen={onOpen}
          />
        ))}
      </ul>
    </section>
  );

  // Top to bottom as the single-line draws it: the 138 kV bus, the transformers, the 34.5 kV buses.
  return (
    <div className="bays">
      {buses[0]}
      {transformers}
      {buses.slice(1)}
    </div>
  );
}
