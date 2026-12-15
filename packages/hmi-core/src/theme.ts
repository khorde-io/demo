/**
 * The active theme: which `data-theme` the document carries, remembered per
 * user in the browser. Framework-agnostic; `hmi-react` adds `useTheme()`.
 */

import type { ThemeInfo } from "@khorde/hmi-theme";
import { createPreference, type StorageLike } from "./preference.ts";
import type { Readable } from "./store.ts";

export interface ThemeServiceOptions {
  themes: readonly ThemeInfo[];
  defaultTheme: string;
  /** Limits the picker to these ids (from the config); defaults to all. */
  allowed?: readonly string[];
  /** Where the choice is remembered; null disables it. */
  storage?: StorageLike | null;
  /** Element that receives `data-theme`; null to manage it yourself. */
  target?: { dataset: Record<string, string | undefined> } | null;
  storageKey?: string;
}

export interface ThemeService extends Readable<string> {
  list(): ThemeInfo[];
  set(id: string): void;
  /** Switches to the theme remembered for this user (or the default). */
  setUser(sub: string | null): void;
}

export function createThemeService(options: ThemeServiceOptions): ThemeService {
  const offered = options.themes.filter((t) => !options.allowed || options.allowed.includes(t.id));
  const ids = offered.map((t) => t.id);
  const target =
    options.target === undefined ? (typeof document === "undefined" ? null : document.documentElement) : options.target;
  const choice = createPreference({
    offered: ids,
    fallback: ids.includes(options.defaultTheme) ? options.defaultTheme : (ids[0] ?? options.defaultTheme),
    storageKey: options.storageKey ?? "khorde.hmi.theme",
    ...(options.storage !== undefined ? { storage: options.storage } : {}),
  });
  const apply = () => {
    if (target) target.dataset.theme = choice.get();
  };
  apply();
  choice.subscribe(apply);
  return { ...choice, list: () => [...offered] };
}
