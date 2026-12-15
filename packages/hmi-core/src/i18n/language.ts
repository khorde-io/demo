/**
 * The language of the HMI: the user's own choice if they made one, else the
 * browser's, else the site's default. Framework-agnostic, like the theme.
 */

import { createPreference, type StorageLike } from "../preference.ts";
import type { Readable } from "../store.ts";

/**
 * The offered locale that suits a list of preferences best ("pt-PT", "en"),
 * taking another region's variant of a language over the next language.
 */
export function matchLocale(wanted: readonly string[], offered: readonly string[]): string | null {
  const base = (l: string) => l.toLowerCase().split("-")[0];
  for (const w of wanted) {
    const match = offered.find((o) => o.toLowerCase() === w.toLowerCase()) ?? offered.find((o) => base(o) === base(w));
    if (match) return match;
  }
  return null;
}

/** A locale's name in its own language: "Português (Brasil)". */
export function localeName(locale: string): string {
  const name = new Intl.DisplayNames([locale], { type: "language" }).of(locale) ?? locale;
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}

export interface LanguageServiceOptions {
  /** Locales to choose from. */
  locales: readonly string[];
  /** When none of the browser's languages is offered. */
  defaultLocale: string;
  /** In order of preference; defaults to the browser's. */
  browserLanguages?: readonly string[];
  storage?: StorageLike | null;
  /** Element whose `lang` follows the language; null to manage it yourself. */
  target?: { lang: string } | null;
}

export interface LanguageService extends Readable<string> {
  list(): { id: string; name: string }[];
  set(locale: string): void;
  /** Switches to the language remembered for this user (or the default). */
  setUser(sub: string | null): void;
}

export function createLanguageService(options: LanguageServiceOptions): LanguageService {
  const { locales, defaultLocale } = options;
  const browser = options.browserLanguages ?? (typeof navigator === "undefined" ? [] : (navigator.languages ?? []));
  const target = options.target === undefined ? (typeof document === "undefined" ? null : document.documentElement) : options.target;
  const choice = createPreference({
    offered: locales,
    fallback: matchLocale(browser, locales) ?? defaultLocale,
    storageKey: "khorde.hmi.locale",
    ...(options.storage !== undefined ? { storage: options.storage } : {}),
  });
  // Screen readers pick their voice from it.
  const apply = () => {
    if (target) target.lang = choice.get();
  };
  apply();
  choice.subscribe(apply);
  return { ...choice, list: () => locales.map((id) => ({ id, name: localeName(id) })) };
}
