import { useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Check, UserRound } from "lucide-react";
import { LANGUAGES, useLanguage } from "../../i18n/languages.js";

interface SidebarAccountProps {
  // The open rail and the drawer show the two buttons side by side with the language code; the
  // collapsed rail stacks them as 44 px squares (icon or flag only).
  expanded: boolean;
  onNavigate?: () => void;
  replace?: boolean;
}

// The button look: 12 px radius, a neutral-200 border on white, neutral-100 on hover and a 3 px
// brand-300 focus ring; brand-50 with a brand-300 border when active (the profile page, the open menu).
const buttonBase =
  "flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";
const idle = "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100";
const active = "border-brand-300 bg-brand-50 text-brand-800";

// The bottom of the rail and the drawer, for every role: a "Moj profil" button (the user icon) and the
// language button (the current flag and code) with its menu. They stay usable while the account setup
// is unfinished (SidebarNav keeps them outside the dimmed, inert links).
function SidebarAccount({ expanded, onNavigate, replace = false }: SidebarAccountProps) {
  const { t } = useTranslation();
  const { current, change } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  // The collapsed rail clips sideways (overflow-x-hidden), so there the menu is placed on the page
  // (fixed) next to the button: its left and bottom edge in px.
  const [fixedAt, setFixedAt] = useState<{ left: number; bottom: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const size = expanded ? "h-12 flex-1" : "h-11 w-11";

  // Like the header's dropdowns: an outside tap or Escape closes the menu.
  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    // Sticky at the bottom of the rail or the drawer: a long list (the admin's) scrolls under it, never
    // over it. White, so the links scrolling behind it do not show through.
    <div data-testid="sidebar-account" className="sticky bottom-0 z-10 mt-auto bg-white px-3 pb-4">
      <div className={`flex gap-2 border-t border-[#EEEDEB] pt-3 ${expanded ? "" : "flex-col items-center"}`}>
        <NavLink
          to="/my-profile"
          onClick={onNavigate}
          replace={replace}
          aria-label={t("sidebar.myProfile")}
          title={t("sidebar.myProfile")}
          className={({ isActive }) => `${buttonBase} ${size} ${isActive ? active : idle}`}
        >
          <UserRound className="h-[22px] w-[22px]" strokeWidth={2} aria-hidden="true" />
        </NavLink>

        <div ref={rootRef} className={`relative ${expanded ? "flex flex-1" : ""}`}>
          <button
            ref={buttonRef}
            type="button"
            onClick={() => {
              if (!expanded && buttonRef.current) {
                const rect = buttonRef.current.getBoundingClientRect();
                setFixedAt({ left: rect.right + 8, bottom: window.innerHeight - rect.bottom });
              }
              setMenuOpen((open) => !open);
            }}
            aria-expanded={menuOpen}
            aria-haspopup="true"
            // The name holds the visible code too (WCAG 2.5.3 Label in Name).
            aria-label={t("sidebar.languageCurrent", { language: current.label, code: current.code.toUpperCase() })}
            title={t("sidebar.language")}
            className={`${buttonBase} ${expanded ? "h-12 w-full" : "h-11 w-11"} ${menuOpen ? active : idle}`}
          >
            <img src={current.flag} alt="" className="h-4 w-[22px] rounded-[2px] object-cover" />
            {expanded && <span className="text-[13px] font-extrabold text-neutral-700">{current.code.toUpperCase()}</span>}
          </button>

          {menuOpen && (
            <div
              data-testid="language-menu"
              aria-label={t("sidebar.language")}
              role="group"
              style={!expanded && fixedAt ? { left: fixedAt.left, bottom: fixedAt.bottom } : undefined}
              className={`z-50 flex w-40 flex-col gap-0.5 rounded-[14px] border border-[#EEEDEB] bg-white p-1.5 shadow-[0_12px_32px_rgba(28,25,23,0.14)] ${
                expanded ? "absolute right-0 bottom-full mb-2" : "fixed"
              }`}
            >
              {LANGUAGES.map((language) => {
                const selected = language.code === current.code;
                return (
                  <button
                    key={language.code}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      change(language.code);
                      setMenuOpen(false);
                      buttonRef.current?.focus();
                    }}
                    className={`flex h-10 cursor-pointer items-center gap-2 rounded-[10px] px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-brand-300 ${
                      selected ? "bg-brand-50 text-brand-800" : "bg-white text-neutral-900 hover:bg-neutral-100"
                    }`}
                  >
                    <img src={language.flag} alt="" className="h-[15px] w-5 rounded-[2px] object-cover" />
                    {language.label}
                    {selected && <Check className="ml-auto h-4 w-4 text-brand-800" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default SidebarAccount;
