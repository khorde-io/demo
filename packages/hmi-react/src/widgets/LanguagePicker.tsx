import { useHmi, useI18n, useReadable } from "../context.tsx";
import type { LanguageService } from "@khorde/hmi-core";

function Picker({ language, className }: { language: LanguageService; className: string | undefined }) {
  const i18n = useI18n();
  const current = useReadable(language);
  return (
    <label className={className}>
      {i18n.t("language.label")}
      <select value={current} onChange={(e) => language.set(e.target.value)}>
        {/* Each in its own language, so people find theirs whatever is on screen. */}
        {language.list().map((l) => (
          <option key={l.id} value={l.id} lang={l.id}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Chooses the language of the HMI, remembered for the user. Nothing when there is only one. */
export function LanguagePicker({ className }: { className?: string }) {
  const { language } = useHmi();
  return language && language.list().length > 1 ? <Picker language={language} className={className} /> : null;
}
