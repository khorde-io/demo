/**
 * The compact shell: which screens get it, and whether it is on. Phones in
 * either orientation and tablets held upright are too small for the full
 * header, so there the menu moves to a bar at the bottom.
 */

import { createContext, useCallback, useContext, useSyncExternalStore } from "react";

export const COMPACT_QUERY = "(max-width: 1000px)";

/** Follows a media query. False where there is no `matchMedia` (a server, some tests). */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window === "undefined" || !window.matchMedia) return () => {};
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  const get = () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(query).matches : false);
  return useSyncExternalStore(subscribe, get, () => false);
}

export const CompactContext = createContext(false);

/** Whether the surrounding `AppShell` is compact, for a screen with a small-display layout of its own. */
export const useCompact = (): boolean => useContext(CompactContext);
