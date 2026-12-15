/** The state of the API link, the agents and the sites, in words: for the footer and the compact shell. */

import type { ConnectionState, Heartbeat } from "@khorde/hmi-core";
import { useConnection, useI18n } from "../context.tsx";
import type { Connectivity } from "../widgets/widgets.tsx";

const CONNECTIVITY: Record<ConnectionState, Connectivity> = { online: "online", offline: "offline", connecting: "unknown", idle: "unknown" };

export interface HealthSources {
  /** Agent heartbeats (from `hmi.agents`). */
  agents?: ReadonlyMap<string, Heartbeat>;
  /** Site/leaf heartbeats (from `hmi.sites`). */
  sites?: ReadonlyMap<string, Heartbeat>;
}

export interface HealthItem {
  id: "api" | "agents" | "sites";
  status: Connectivity;
  text: string;
}

function worst(beats: readonly Heartbeat[]): Connectivity {
  if (beats.some((b) => b.status === "offline")) return "offline";
  if (beats.some((b) => b.status === "unknown")) return "unknown";
  return "online";
}

export function useHealth({ agents, sites }: HealthSources): HealthItem[] {
  const i18n = useI18n();
  const connection = useConnection();
  const agentList = agents ? [...agents.values()] : [];
  const siteList = sites ? [...sites.values()] : [];
  const items: HealthItem[] = [{ id: "api", status: CONNECTIVITY[connection], text: i18n.t("shell.api", { state: i18n.t(`connection.${connection}`) }) }];
  if (agentList.length > 0) {
    const online = agentList.filter((a) => a.status === "online").length;
    items.push({ id: "agents", status: worst(agentList), text: i18n.t("shell.agents", { online, total: agentList.length }) });
  }
  if (siteList.length > 0) {
    items.push({ id: "sites", status: worst(siteList), text: i18n.t("shell.sites", { state: i18n.t(`heartbeat.${worst(siteList)}`) }) });
  }
  return items;
}
