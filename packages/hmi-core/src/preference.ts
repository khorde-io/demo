/**
 * A choice a user makes from a fixed set (the theme, the language),
 * remembered per user in the browser.
 */

import { writable, type Readable } from "./store.ts";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PreferenceOptions {
  offered: readonly string[];
  /** Used until the user chooses. */
  fallback: string;
  storageKey: string;
  /** Where the choice is remembered; null disables it. Defaults to `localStorage`. */
  storage?: StorageLike | null;
}

export interface Preference extends Readable<string> {
  /** Chooses and remembers; ignores an id that is not offered. */
  set(id: string): void;
  /** Switches to what this user chose last (or the fallback). */
  setUser(sub: string | null): void;
}

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export function createPreference({ offered, fallback, storageKey, storage: given }: PreferenceOptions): Preference {
  const storage = given === undefined ? safe(() => globalThis.localStorage ?? null, null) : given;
  let user: string | null = null;
  const key = () => (user ? `${storageKey}.${user}` : storageKey);
  const remembered = () => {
    const id = safe(() => storage?.getItem(key()) ?? null, null);
    return id !== null && offered.includes(id) ? id : fallback;
  };
  const state = writable(remembered());
  return {
    get: state.get,
    subscribe: state.subscribe,
    set(id) {
      if (!offered.includes(id)) return;
      state.set(id);
      safe(() => storage?.setItem(key(), id), undefined);
    },
    setUser(sub) {
      // The session changes with every token renewal; only another user changes the choice.
      if (sub === user) return;
      user = sub;
      state.set(remembered());
    },
  };
}
