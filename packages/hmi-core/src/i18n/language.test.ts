import { describe, expect, it } from "vitest";
import type { StorageLike } from "../preference.ts";
import { createLanguageService, localeName, matchLocale } from "./language.ts";

const OFFERED = ["en", "pt-BR"];

describe("matchLocale", () => {
  it.each([
    [["pt-BR", "en"], "pt-BR"],
    [["pt-PT"], "pt-BR"],
    [["pt"], "pt-BR"],
    [["en-GB", "pt-BR"], "en"],
    [["de-DE", "pt-PT", "en"], "pt-BR"],
    [["de-DE"], null],
    [[], null],
  ])("%j picks %s", (wanted, expected) => {
    expect(matchLocale(wanted, OFFERED)).toBe(expected);
  });
});

describe("language service", () => {
  const setup = (browserLanguages: string[]) => {
    const data = new Map<string, string>();
    const storage: StorageLike = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
    const target = { lang: "" };
    return { target, language: createLanguageService({ locales: OFFERED, defaultLocale: "en", browserLanguages, storage, target }) };
  };

  it("starts in the browser's language, or the site's when it isn't offered", () => {
    expect(setup(["pt-PT"]).language.get()).toBe("pt-BR");
    expect(setup(["de"]).language.get()).toBe("en");
  });

  it("remembers each user's choice and marks the document with it", () => {
    const { language, target } = setup(["en-US"]);
    language.setUser("ana");
    language.set("pt-BR");
    expect(target.lang).toBe("pt-BR");
    language.setUser("bob");
    expect(target.lang).toBe("en");
    language.setUser("ana");
    expect(language.get()).toBe("pt-BR");
    language.set("xx");
    expect(language.get()).toBe("pt-BR");
  });

  it("names each language in its own words", () => {
    expect(OFFERED.map(localeName)).toEqual(["English", "Português (Brasil)"]);
  });
});
