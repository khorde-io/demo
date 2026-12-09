import { useNoteCounts } from "@khorde/hmi-react";
import { useMemo } from "react";
import { plant } from "./plant.ts";

/** A bay's notes show on its breaker, the symbol that opens the bay. */
const BAY_OF_CB = new Map(plant.bays.map((b) => [b.cb, b.id]));

export interface EquipmentNotes {
  /** Whether a symbol shows the note badge. */
  hasNotes: (equipment: string) => boolean;
  /** Reads the counts again, after a note changed. */
  refresh: () => void;
}

/** Note badges for one screen: one request for its `patterns`, refreshed by the hook and after a change. */
export function useEquipmentNotes(patterns: readonly string[]): EquipmentNotes {
  const { count, refresh } = useNoteCounts(patterns);
  return useMemo(() => {
    const bay = (id: string) => BAY_OF_CB.get(id);
    return { hasNotes: (id: string) => count(id) > 0 || count(bay(id) ?? "") > 0, refresh };
  }, [count, refresh]);
}
