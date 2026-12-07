import { useTranslation } from "react-i18next";
import i18n from "./config.js";

export interface Language {
  code: "bs" | "en";
  // The language's own name, never translated ("Bosanski", "English").
  label: string;
  flag: string;
}

// The interface languages, shared by the auth pages' LanguageSwitcher and the sidebar's toggle.
export const LANGUAGES: Language[] = [
  { code: "bs", label: "Bosanski", flag: "https://flagcdn.com/24x18/ba.png" },
  { code: "en", label: "English", flag: "https://flagcdn.com/24x18/gb.png" },
];

// Bosnian is in the main bundle (config.ts); the other languages are their own chunk. The server's
// texts need nothing for English: they are English already (serverMessages.ts).
const LOADERS: Partial<Record<Language["code"], () => Promise<{ default: Record<string, unknown> }>>> = {
  en: () => import("./locales/en.json"),
};

// Loads a language's translations once; resolves when they are ready.
export async function loadLanguage(code: Language["code"]): Promise<void> {
  if (i18n.hasResourceBundle(code, "translation")) return;
  const loader = LOADERS[code];
  if (!loader) return;
  const { default: translation } = await loader();
  i18n.addResourceBundle(code, "translation", translation, true, true);
}

// The current language, the other one (the collapsed sidebar's one-tap switch) and the change.
export function useLanguage() {
  const { i18n: instance } = useTranslation();
  const current = LANGUAGES.find((language) => language.code === instance.language) ?? LANGUAGES[0]!;
  const other = LANGUAGES.find((language) => language.code !== current.code)!;
  // The current language stays on screen until the new one is loaded, so no key ever shows untranslated.
  const change = (code: Language["code"]) => {
    if (instance.hasResourceBundle(code, "translation")) {
      void instance.changeLanguage(code);
      return;
    }
    loadLanguage(code)
      .then(() => instance.changeLanguage(code))
      .catch((err) => console.error("Error loading the language:", err));
  };
  return { current, other, change };
}
