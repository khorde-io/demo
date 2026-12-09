/**
 * Which equipment has notes, for the note badges on a screen. The hub answers
 * a query, not a subscription, so the counts are read for the whole screen in
 * one request (its patterns, never one per symbol): on mount, every
 * `refreshEveryMs`, and on `refresh()`, which a notes tab calls after a change.
 * A failed read keeps the last counts.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useHmi } from "../context.tsx";

export interface NoteCounts {
  /** How many notes the equipment has; 0 when none or not read yet. */
  count: (equipment: string) => number;
  /** Reads the counts again now. */
  refresh: () => void;
}

export function useNoteCounts(patterns: readonly string[], refreshEveryMs = 60_000): NoteCounts {
  const { backend } = useHmi();
  const [counts, setCounts] = useState<ReadonlyMap<string, number>>(new Map());
  const key = patterns.join("|");

  const refresh = useCallback(() => {
    if (!backend || key === "") return;
    backend.noteCounts(key.split("|")).then(setCounts, () => {});
  }, [backend, key]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, refreshEveryMs);
    return () => clearInterval(timer);
  }, [refresh, refreshEveryMs]);

  return useMemo(() => ({ count: (equipment: string) => counts.get(equipment) ?? 0, refresh }), [counts, refresh]);
}
