import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Menu } from "lucide-react";
import { BOTTOM_NAV_ITEMS, type BottomNavRole } from "./bottomNavItems.js";
import { prefetchPath } from "../../routes/prefetch.js";

interface BottomNavProps {
  role: BottomNavRole;
  // "More" opens the drawer with every link.
  onOpenMore: () => void;
  isMoreOpen: boolean;
  // The account setup is unfinished: the page items are dimmed and unusable, like the sidebar's
  // links; "More" still opens the drawer (for My profile and the language at its bottom).
  locked?: boolean;
}

const itemStyle = "relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 px-1 text-[11px] leading-tight transition-colors";

// The phone bar of a store or restaurant (below md). Layout gives <main> bottom padding for it.
function BottomNav({ role, onOpenMore, isMoreOpen, locked = false }: BottomNavProps) {
  const { t } = useTranslation();

  return (
    <nav
      aria-label={t("bottomNav.label")}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="flex">
        {BOTTOM_NAV_ITEMS[role].map(({ to, labelKey, icon: Icon }) => (
          <li
            key={to}
            aria-disabled={locked || undefined}
            inert={locked}
            className={`flex flex-1 ${locked ? "pointer-events-none select-none opacity-50" : ""}`}
          >
            <NavLink
              to={to}
              end={to === "/dashboard"}
              // A touch (or hover) starts loading the page before the tap ends.
              onTouchStart={() => prefetchPath(to, role)}
              onMouseEnter={() => prefetchPath(to, role)}
              onFocus={() => prefetchPath(to, role)}
              className={({ isActive }) =>
                `${itemStyle} ${isActive ? "font-medium text-brand-800" : "text-neutral-500 hover:text-neutral-900"}`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute inset-x-4 top-0 h-1 rounded-b-full bg-brand-800" />}
                  <Icon className="h-5 w-5 shrink-0" strokeWidth={1.8} />
                  <span className="max-w-full truncate">{t(labelKey)}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
        <li className="flex flex-1">
          <button
            type="button"
            onClick={onOpenMore}
            aria-haspopup="dialog"
            aria-expanded={isMoreOpen}
            className={`${itemStyle} cursor-pointer text-neutral-500 hover:text-neutral-900`}
          >
            <Menu className="h-5 w-5 shrink-0" strokeWidth={1.8} />
            <span className="max-w-full truncate">{t("bottomNav.more")}</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}

export default BottomNav;
