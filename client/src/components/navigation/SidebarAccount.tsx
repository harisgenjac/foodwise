import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../context/AuthContext.js";
import { LANGUAGES, useLanguage } from "../../i18n/languages.js";
import { userIdentity } from "../../utils/userIdentity.js";
import UserAvatar from "../common/UserAvatar.js";

interface SidebarAccountProps {
  // The open rail and the drawer show the name and both languages; the collapsed rail only the
  // avatar and a one-tap switch to the other language.
  expanded: boolean;
  onNavigate?: () => void;
  replace?: boolean;
}

// The bottom block of the rail and the drawer, for every role: a row to My profile with the avatar,
// the name and the role, and the BS | EN language toggle. It stays usable while the account setup
// is unfinished (SidebarNav keeps it outside the dimmed, inert links).
function SidebarAccount({ expanded, onNavigate, replace = false }: SidebarAccountProps) {
  const { user } = useAuth();
  const { t } = useTranslation();
  const { current, other, change } = useLanguage();
  const { roleLabel, avatarUrl, displayName, initials } = userIdentity(user, t);
  const profileLabel = `${t("sidebar.myProfile")}: ${displayName}`;

  const profileClass = ({ isActive }: { isActive: boolean }) =>
    `relative flex min-h-11 items-center gap-3 rounded-lg transition-colors ${expanded ? "px-3 py-2" : "justify-center px-0 py-1.5"} ${
      isActive ? "bg-brand-50 text-brand-800" : "text-neutral-800 hover:bg-neutral-100"
    }`;

  return (
    <div data-testid="sidebar-account" className="mt-auto border-t border-neutral-100 px-3 pt-3 pb-4">
      <NavLink
        to="/my-profile"
        onClick={onNavigate}
        replace={replace}
        aria-label={profileLabel}
        title={expanded ? undefined : displayName}
        className={profileClass}
      >
        {({ isActive }) => (
          <>
            {isActive && <span className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-brand-800" />}
            <UserAvatar avatarUrl={avatarUrl} initials={initials} alt="" className="h-9 w-9 text-sm" />
            {expanded && (
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-sm font-medium">{displayName}</span>
                <span className="truncate text-xs text-neutral-500">{roleLabel}</span>
              </span>
            )}
          </>
        )}
      </NavLink>

      {expanded ? (
        <div
          role="group"
          aria-label={t("sidebar.language")}
          data-testid="language-toggle"
          className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-neutral-100 p-1"
        >
          {LANGUAGES.map((language) => {
            const active = language.code === current.code;
            return (
              <button
                key={language.code}
                type="button"
                aria-pressed={active}
                aria-label={language.label}
                onClick={() => change(language.code)}
                className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-brand-800 md:min-h-8 ${
                  active ? "bg-white text-brand-800 shadow-sm" : "text-neutral-600 hover:text-neutral-900"
                }`}
              >
                <img src={language.flag} alt="" className="h-3 w-4 rounded-[2px] object-cover" />
                {language.code.toUpperCase()}
              </button>
            );
          })}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => change(other.code)}
          title={t("sidebar.switchLanguage", { language: other.label })}
          aria-label={t("sidebar.switchLanguage", { language: other.label })}
          data-testid="language-switch-compact"
          className="mx-auto mt-2 flex h-8 w-11 cursor-pointer items-center justify-center rounded-md bg-neutral-100 text-xs font-semibold text-neutral-700 hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-brand-800"
        >
          {other.code.toUpperCase()}
        </button>
      )}
    </div>
  );
}

export default SidebarAccount;
