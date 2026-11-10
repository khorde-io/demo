import { AppShell, AuthGate, BottomNav, Footer, Header, HmiProvider, LanguagePicker, roleKey, useI18n, useReadable } from "@khorde/hmi-react";
import { RATED_KW } from "@khorde/demo-plant";
import { SCENARIOS, type Scenario } from "@khorde/demo-plant/sim";
import { Suspense, lazy, use, useEffect, useState } from "react";
import { startOnce, type Booted } from "./boot.ts";
import type { BenchCommand } from "./InterlockWorkbench.tsx";
import { DEV_PAGES, PAGES, parseRoute, routeHash, type PageId, type Route } from "./navigation.ts";
import { navIcon } from "./navIcons.tsx";
import { plant } from "./plant.ts";
import { AlarmsScreen } from "./screens/AlarmsScreen.tsx";
import { CommsScreen } from "./screens/CommsScreen.tsx";
import { EventsScreen } from "./screens/EventsScreen.tsx";
import { OverviewScreen } from "./screens/OverviewScreen.tsx";
import { SubstationScreen } from "./screens/SubstationScreen.tsx";
import { TrendsScreen } from "./screens/TrendsScreen.tsx";
import { WindFarmScreen } from "./screens/WindFarmScreen.tsx";

// Loaded only when opened, and left out of a build without development pages:
// the flag is replaced by a constant at build time, so the imports go with it
// (it has to be spelled out here for that, not imported).
const DEV = import.meta.env.VITE_DEV_PAGES !== "false";
const InterlockWorkbench = DEV ? lazy(() => import("./InterlockWorkbench.tsx").then((m) => ({ default: m.InterlockWorkbench }))) : null;
const SymbolSheet = DEV ? lazy(() => import("./SymbolSheet.tsx").then((m) => ({ default: m.SymbolSheet }))) : null;
const PerfBench = DEV ? lazy(() => import("./PerfBench.tsx").then((m) => ({ default: m.PerfBench }))) : null;

const BENCH: BenchCommand[] = [
  { key: { agent: plant.agents.substation, equipment: "vds.sub.mv.bc.cb", name: "pos.close" }, verb: "Close" },
  { key: { agent: plant.agents.substation, equipment: "vds.sub.mv.a.f1.es", name: "pos.close" }, verb: "Close" },
  { key: { agent: plant.agents.substation, equipment: "vds.sub.mv.a.f1.cb", name: "pos.close" }, verb: "Close" },
  { key: { agent: plant.agents.substation, equipment: "vds.sub.mv.a.tr1.cb", name: "pos.close" }, verb: "Close" },
  { key: { agent: plant.agents.substation, equipment: "vds.sub.hv.l1.ds", name: "pos.open" }, verb: "Open" },
  { key: { agent: plant.agents.windfarm, equipment: "vds.wf.f1.t01", name: "start" }, verb: "Start" },
];

const LOGO = <span className="logo-mark" aria-hidden="true" />;

function useRoute(): [Route, (route: Route) => void] {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return [route, (r) => (window.location.hash = routeHash(r))];
}

function crumbs(route: Route, page: string, equipmentName: (id: string) => string) {
  const site = { label: "Ventos da Serra", href: "#overview" };
  return route.focus ? [site, { label: page, href: `#${route.page}` }, { label: equipmentName(route.focus) }] : [site, { label: page }];
}

function Frame({ booted }: { booted: Booted }) {
  const { hmi, site } = booted;
  const i18n = useI18n();
  const [route, go] = useRoute();
  const beats = useReadable(hmi.agents ?? { get: () => new Map(), subscribe: () => () => {} });
  const session = useReadable(hmi.auth);
  const theme = useReadable(hmi.theme);
  const [scenario, setScenario] = useState<Scenario>("showcase");
  const navigate = (page: PageId, focus?: string) => go({ page, focus: focus ?? null });
  const focus = (id: string | null) => go({ page: route.page, focus: id });

  const screen = (() => {
    switch (route.page) {
      case "substation":
        return <SubstationScreen focus={route.focus} onFocus={focus} />;
      case "windfarm":
        return <WindFarmScreen focus={route.focus} onFocus={focus} />;
      case "alarms":
        return <AlarmsScreen onNavigate={navigate} />;
      case "events":
        return <EventsScreen />;
      case "trends":
        return <TrendsScreen />;
      case "comms":
        return <CommsScreen agents={hmi.agents} onOpenTurbine={(id) => navigate("windfarm", id)} />;
      case "interlocks":
        return InterlockWorkbench && <InterlockWorkbench commands={BENCH} backend={site?.backend ?? null} />;
      case "symbols":
        return SymbolSheet && <SymbolSheet />;
      case "perf":
        return PerfBench && <PerfBench hubAvailable={!site} simUrl={import.meta.env.VITE_SIM_URL ?? "http://localhost:8091"} />;
      default:
        return <OverviewScreen onNavigate={navigate} />;
    }
  })();

  const pageName = (id: PageId) => i18n.t(`app.page.${id}`);
  const pageLabel = pageName(route.page);
  const subtitle = i18n.t("app.frame.subtitle", { mw: i18n.formatNumber((plant.turbines.length * RATED_KW) / 1000), count: plant.turbines.length });
  const nav = PAGES.map((p) => ({ id: p.id, label: pageName(p.id), href: `#${p.id}`, icon: navIcon(p.id) }));
  const pickers = (
    <>
      {site && (
        <label className="footer-theme">
          {i18n.t("app.frame.scenario")}
          <select
            value={scenario}
            onChange={(e) => {
              const s = e.target.value as Scenario;
              setScenario(s);
              site.scenario(s);
            }}
          >
            {SCENARIOS.map((s) => (
              <option key={s} value={s}>
                {i18n.t(`app.scenario.${s}`)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="footer-theme">
        {i18n.t("app.frame.theme")}
        <select value={theme} onChange={(e) => hmi.theme.set(e.target.value)}>
          {hmi.theme.list().map((t) => (
            <option key={t.id} value={t.id}>
              {i18n.t(t.nameKey)}
            </option>
          ))}
        </select>
      </label>
      <LanguagePicker className="footer-theme" />
    </>
  );
  const version = <span>{site ? i18n.t("app.frame.simulator") : hmi.config.api.http} · {i18n.t("app.frame.version")}</span>;
  return (
    <AppShell
      title={route.focus ? `${pageLabel}: ${i18n.equipmentName(route.focus)}` : pageLabel}
      header={
        <Header
          site={{ name: hmi.config.siteName, subtitle, logo: LOGO }}
          nav={nav}
          active={route.page}
          onNavigate={(id) => navigate(id as PageId)}
          breadcrumb={crumbs(route, pageLabel, (id) => i18n.equipmentName(id))}
          user={session.user ? { name: session.user.name, role: i18n.t(roleKey(session.roles)) } : null}
          // In a public demo, back to the sign-in screen and its list of accounts.
          onSwitchUser={() => void (hmi.config.demo ? hmi.auth.logout() : hmi.auth.login())}
          onSignOut={() => void hmi.auth.logout()}
          {...(hmi.auth.can("ackAlarm") ? { onAck: (a: { instanceId: string }) => void hmi.alarms.ack(a.instanceId) } : {})}
          onOpenAlarms={() => navigate("alarms")}
        />
      }
      footer={
        <Footer agents={beats}>
          {pickers}
          {DEV_PAGES.map((p) => (
            <a key={p.id} className="footer-link" href={`#${p.id}`}>
              {pageName(p.id)}
            </a>
          ))}
          {hmi.config.demo && <span className="footer-shared">{i18n.t("auth.demo.sharedShort")}</span>}
          {version}
        </Footer>
      }
      compactNav={
        <BottomNav nav={nav} active={route.page} onNavigate={(id) => navigate(id as PageId)} agents={beats}>
          {/* Without the development pages: they are made for a large display. */}
          <Footer agents={beats}>
            {pickers}
            {hmi.config.demo && <span className="footer-shared">{i18n.t("auth.demo.sharedShort")}</span>}
            {version}
          </Footer>
        </BottomNav>
      }
    >
      <Suspense fallback={null}>{screen}</Suspense>
    </AppShell>
  );
}

/** Waits for the live services (registry, alarms, heartbeats) before showing the screens. */
function Started({ booted }: { booted: Booted }) {
  use(startOnce(booted.hmi));
  return <Frame booted={booted} />;
}

function Starting() {
  const i18n = useI18n();
  return (
    <div className="boot-screen" role="status">
      {i18n.t("connection.connecting")}…
    </div>
  );
}

export function App({ booted }: { booted: Booted }) {
  const { hmi } = booted;
  return (
    <HmiProvider hmi={hmi}>
      <AuthGate auth={hmi.auth} site={hmi.config.siteName} logo={LOGO} demoAccounts={hmi.config.demo?.accounts}>
        <Suspense fallback={<Starting />}>
          <Started booted={booted} />
        </Suspense>
      </AuthGate>
    </HmiProvider>
  );
}

