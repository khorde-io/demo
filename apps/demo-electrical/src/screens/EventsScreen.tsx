import { AlarmHistoryList, FilterBar, useI18n } from "@khorde/hmi-react";
import { useMemo, useState } from "react";

const RANGES = [
  { id: "1h", ms: 3600e3 },
  { id: "8h", ms: 8 * 3600e3 },
  { id: "24h", ms: 24 * 3600e3 },
] as const;

const KINDS = [
  { id: "all", categories: undefined },
  { id: "alarm", categories: ["alarm"] },
  { id: "command", categories: ["command"] },
] as const;

const AREAS = [
  { id: "all", name: "app.events.allAreas", areas: undefined },
  { id: "sub", name: "app.page.substation", areas: ["vds.sub.>"] },
  { id: "wf", name: "app.page.windfarm", areas: ["vds.wf.>"] },
] as const;

/**
 * L4: what happened in a time range, read-only: alarm changes, acks, shelves
 * and commands sent. The range is fixed when picked, not sliding.
 */
export function EventsScreen() {
  const i18n = useI18n();
  const [range, setRange] = useState<(typeof RANGES)[number]["id"]>("1h");
  const [area, setArea] = useState<(typeof AREAS)[number]["id"]>("all");
  const [kind, setKind] = useState<(typeof KINDS)[number]["id"]>("all");
  const [now, setNow] = useState(() => Date.now());
  const ms = RANGES.find((r) => r.id === range)?.ms ?? 3600e3;
  const span = useMemo(() => ({ from: new Date(now - ms), to: new Date(now + 60e3) }), [now, ms]);
  const filter = useMemo(() => {
    const areas = AREAS.find((a) => a.id === area)?.areas;
    const categories = KINDS.find((k) => k.id === kind)?.categories;
    return { ...(areas ? { areas: [...areas] } : {}), ...(categories ? { categories: [...categories] } : {}) };
  }, [area, kind]);
  const pick = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setNow(Date.now());
  };
  return (
    <div className="page">
      <section className="page-panel page-wide">
        <FilterBar
          title={<h2 className="eyebrow events-title">{i18n.t("app.page.events")}</h2>}
          active={(area === "all" ? 0 : 1) + (kind === "all" ? 0 : 1)}
          actions={
            <button type="button" className="kh-btn kh-btn--sm events-refresh" onClick={() => setNow(Date.now())}>
              {i18n.t("app.events.refresh")}
            </button>
          }
        >
          <div className="kh-seg" role="group" aria-label={i18n.t("app.events.range")}>
            {RANGES.map((r) => (
              <button key={r.id} type="button" aria-pressed={range === r.id} onClick={() => pick(setRange)(r.id)}>
                {i18n.t(`app.events.ranges.${r.id}`)}
              </button>
            ))}
          </div>
          <div className="kh-seg" role="group" aria-label={i18n.t("app.events.kind")}>
            {KINDS.map((k) => (
              <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => pick(setKind)(k.id)}>
                {i18n.t(`app.events.kinds.${k.id}`)}
              </button>
            ))}
          </div>
          <div className="kh-seg" role="group" aria-label={i18n.t("app.events.area")}>
            {AREAS.map((a) => (
              <button key={a.id} type="button" aria-pressed={area === a.id} onClick={() => pick(setArea)(a.id)}>
                {i18n.t(a.name)}
              </button>
            ))}
          </div>
        </FilterBar>
        <AlarmHistoryList from={span.from} to={span.to} filter={filter} />
      </section>
    </div>
  );
}
