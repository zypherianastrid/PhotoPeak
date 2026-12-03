import { TRANSLATIONS, type Language, type TranslationDict } from "./translations";
import { useSettingsStore } from "../stores/settingsStore";

export function useTranslation(): { lang: Language; t: TranslationDict } {
  const lang = useSettingsStore((s) => s.language);
  return { lang, t: TRANSLATIONS[lang] };
}
