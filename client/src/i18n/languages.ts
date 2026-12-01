import { useTranslation } from "react-i18next";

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

// The current language, the other one (the collapsed sidebar's one-tap switch) and the change.
export function useLanguage() {
  const { i18n } = useTranslation();
  const current = LANGUAGES.find((language) => language.code === i18n.language) ?? LANGUAGES[0]!;
  const other = LANGUAGES.find((language) => language.code !== current.code)!;
  const change = (code: Language["code"]) => {
    void i18n.changeLanguage(code);
  };
  return { current, other, change };
}
