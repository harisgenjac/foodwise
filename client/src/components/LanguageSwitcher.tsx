import { useEffect, useRef, useState } from "react";
import { LANGUAGES, useLanguage, type Language } from "../i18n/languages.js";

// The language dropdown of the pages outside the app's layout (login, forgot and set password, the
// 404 page); inside the layout the sidebar's toggle (LanguageToggle) takes its place.
function LanguageSwitcher() {
  const { current: currentLanguage, change } = useLanguage();
  const [isLangOpen, setIsLangOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Like the header's other dropdowns: an outside tap or Escape closes it.
  useEffect(() => {
    if (!isLangOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setIsLangOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setIsLangOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isLangOpen]);

  const handleLanguageChange = (code: Language["code"]) => {
    change(code);
    setIsLangOpen(false);
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={buttonRef}
        onClick={() => setIsLangOpen(!isLangOpen)}
        aria-expanded={isLangOpen}
        // 44 px high touch target below md.
        className="flex min-h-11 items-center gap-1 px-2 py-2 rounded-lg hover:bg-neutral-100 text-sm font-medium md:min-h-0 md:px-3"
      >
        <img src={currentLanguage.flag} alt={currentLanguage.label} className="w-5 h-4 object-cover rounded-sm" />
        <span>{currentLanguage.code.toUpperCase()}</span>
      </button>

      {isLangOpen && (
        <div className="absolute right-0 top-full mt-2 w-40 bg-white border border-neutral-200 rounded-lg shadow-lg z-50">
          {LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              onClick={() => handleLanguageChange(lang.code)}
              className={`w-full flex min-h-11 items-center gap-2 px-4 py-2 text-left hover:bg-neutral-100 md:min-h-0 ${
                lang.code === currentLanguage.code ? "bg-brand-50 text-brand-800" : ""
              }`}
            >
              <img src={lang.flag} alt={lang.label} className="w-5 h-4 object-cover rounded-sm" />
              <span>{lang.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default LanguageSwitcher;
