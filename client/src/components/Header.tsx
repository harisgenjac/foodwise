import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext.js";
import { useNavigate, useLocation, Link } from "react-router-dom";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  Bell,
  BellOff,
  CheckCheck,
  ChevronDown,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShoppingCart,
  UserRound,
} from "lucide-react";
import Logo from "./brand/Logo.js";
import { useNotifications } from "../context/NotificationsContext.js";
import { useCart } from "../context/CartContext.js";
import UserAvatar from "./common/UserAvatar.js";
import { userIdentity } from "../utils/userIdentity.js";
import NotificationItem from "./notifications/NotificationItem.js";
import { MOBILE_DRAWER_ID } from "./navigation/MobileDrawer.js";
import { hasBottomNav } from "./navigation/bottomNavItems.js";

const DROPDOWN_LIMIT = 8;

// The search field of a restaurant (the marketplace) and a store (its own products): Enter opens
// `path`?q=<text>, whose name filter it fills, and clears the field. No suggestions yet. On phones
// (below sm) it fills the header up to the icons, 40 px high and fully rounded, with 16 px text (iOS
// does not zoom into it); from md up the 46 px field. A tablet (sm to md) has no room for it.
const SEARCH = {
  RESTAURANT: { path: "/search", label: "header.search" },
  STORE: { path: "/my-products", label: "header.searchStore" },
} as const;

function HeaderSearch({ role }: { role: keyof typeof SEARCH }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const { path, label } = SEARCH[role];

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = text.trim();
    navigate(query ? `${path}?q=${encodeURIComponent(query)}` : path);
    setText("");
  };

  return (
    <form role="search" onSubmit={onSubmit} className="min-w-0 flex-1 max-md:mr-1 sm:hidden md:mx-4 md:block md:max-w-[560px]">
      <label className="flex h-10 items-center gap-2 rounded-full bg-neutral-100 px-3.5 text-neutral-600 md:h-[46px] md:gap-2.5 md:rounded-xl md:px-4 focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-brand-300">
        <Search className="h-5 w-5 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span className="sr-only">{t(label)}</span>
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={t(label)}
          className="min-w-0 flex-1 bg-transparent text-base text-ellipsis text-neutral-900 outline-none placeholder:text-neutral-600 md:text-[15px]"
        />
      </label>
    </form>
  );
}

// The name of a header button with a count badge (the cart, the bell): the count is part of the name
// and the badge only shows it (aria-hidden). Above 9 the badge shows "9+", so the name says "more
// than 9", keeping the visible text in the name (WCAG 2.5.3 Label in Name).
const BADGE_MAX = 9;
const badgeName = (count: number, plain: string, withCount: (count: number) => string, overflow: string) =>
  count <= 0 ? plain : count > BADGE_MAX ? overflow : withCount(count);

interface HeaderProps {
  // The desktop rail (md and up).
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  // The phone drawer (below md).
  isMenuOpen?: boolean;
  onOpenMenu?: () => void;
  // While the account setup is unfinished only the profile menu and the phone menu button (the
  // drawer, for My profile and the language) can be used.
  locked?: boolean;
}

function Header({ isSidebarOpen, onToggleSidebar, isMenuOpen = false, onOpenMenu, locked = false }: HeaderProps) {
  const { user, logout } = useAuth();
  const { t } = useTranslation();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const { notifications, unreadCount, markAllAsRead } = useNotifications();
  const { count: cartCount } = useCart();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const notifRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  // A page change closes both dropdowns (the bottom bar and links outside the header navigate too).
  useEffect(() => {
    setIsNotifOpen(false);
    setIsDropdownOpen(false);
  }, [pathname]);

  // Escape closes an open dropdown and gives focus back to its button.
  useEffect(() => {
    if (!isNotifOpen && !isDropdownOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (isNotifOpen) bellRef.current?.focus();
      if (isDropdownOpen) profileButtonRef.current?.focus();
      setIsNotifOpen(false);
      setIsDropdownOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isNotifOpen, isDropdownOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) {
        setIsNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login");
    } catch (err) {
      console.error("Error logging out:", err);
      toast.error(t("header.logoutError"));
    }
  };

  const toggleLabel = isSidebarOpen
    ? t("header.collapseSidebar")
    : t("header.expandSidebar");
  const ToggleIcon = isSidebarOpen ? PanelLeftClose : PanelLeftOpen;
  const { roleLabel, avatarUrl, displayName, initials } = userIdentity(user, t);

  return (
    <header className="sticky top-0 z-50 flex items-center justify-between h-16 px-4 bg-white/90 backdrop-blur border-b border-neutral-200">
      {/* A store or restaurant phone (below sm) has neither the menu button nor the logo: "Više" in the
          bottom bar opens the drawer and the search takes the room. Roles without the bottom bar
          (admins, headquarters) keep both. */}
      <div className={`min-w-0 items-center gap-2 sm:gap-3 ${hasBottomNav(user?.role) ? "hidden sm:flex" : "flex"}`}>
        {/* Below md the drawer (also while locked: its bottom block holds My profile and the
            language); from md up the same place collapses the rail. */}
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label={t("header.openMenu")}
          aria-haspopup="dialog"
          aria-expanded={isMenuOpen}
          aria-controls={isMenuOpen ? MOBILE_DRAWER_ID : undefined}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent md:hidden focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
        >
          <Menu className="h-5 w-5" strokeWidth={1.8} />
        </button>
        <button
          onClick={onToggleSidebar}
          disabled={locked}
          aria-label={toggleLabel}
          title={toggleLabel}
          className="hidden md:inline-flex p-2 rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
        >
          <ToggleIcon className="h-5 w-5" strokeWidth={1.8} />
        </button>
        <Link
          to="/dashboard"
          aria-disabled={locked}
          tabIndex={locked ? -1 : undefined}
          className={`flex items-center gap-2 rounded-lg focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300 ${locked ? "pointer-events-none" : ""}`}
        >
          {/* The full logo on a computer with the sidebar open; the mark alone on phones and with the
              sidebar collapsed (it is then named for screen readers). */}
          <span className={isSidebarOpen ? "md:hidden" : ""}>
            <Logo variant="mark" className="h-9 w-9 sm:h-10 sm:w-10" />
          </span>
          {isSidebarOpen && (
            <span className="hidden md:inline-flex">
              <Logo variant="full" className="h-10 w-10" textClassName="text-xl" />
            </span>
          )}
        </Link>
      </div>

      {(user?.role === "RESTAURANT" || user?.role === "STORE") && !locked && <HeaderSearch role={user.role} />}

      {/* The language is switched at the bottom of the sidebar and the drawer. */}
      <div className="flex shrink-0 items-center sm:gap-1">

        {user?.role === "RESTAURANT" && (
          <Link
            to="/cart"
            aria-label={badgeName(cartCount, t("header.cartLabel"), (count) => t("header.cartLabelCount", { count }), t("header.cartLabelOverflow"))}
            aria-disabled={locked || undefined}
            tabIndex={locked ? -1 : undefined}
            className={`relative flex h-11 w-11 items-center justify-center md:h-auto md:w-auto md:p-2 rounded-full text-neutral-600 hover:bg-neutral-100 transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300 ${
              locked ? "pointer-events-none opacity-40" : ""
            }`}
          >
            <ShoppingCart className="h-5 w-5" strokeWidth={1.8} />
            {cartCount > 0 && (
              <span aria-hidden="true" className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-brand-800 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                {cartCount > BADGE_MAX ? `${BADGE_MAX}+` : cartCount}
              </span>
            )}
          </Link>
        )}

        <div className="relative" ref={notifRef}>
          <button
            ref={bellRef}
            onClick={() => setIsNotifOpen(!isNotifOpen)}
            disabled={locked}
            aria-label={badgeName(
              unreadCount,
              t("header.notificationsLabel"),
              (count) => t("header.notificationsLabelCount", { count }),
              t("header.notificationsLabelOverflow"),
            )}
            aria-expanded={isNotifOpen}
            // 44 px touch target below md; the icon keeps its size.
            className="relative flex h-11 w-11 items-center justify-center md:h-auto md:w-auto md:p-2 rounded-full text-neutral-600 hover:bg-neutral-100 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
          >
            <Bell className="h-5 w-5" strokeWidth={1.8} />
            {unreadCount > 0 && (
              <span aria-hidden="true" className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-brand-800 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                {unreadCount > BADGE_MAX ? `${BADGE_MAX}+` : unreadCount}
              </span>
            )}
          </button>

          {isNotifOpen && (
            // Header and footer stay fixed; only the list scrolls, so "view all" is always visible.
            // Below sm a full-width panel fixed under the header (the dropdown would be cut off at the
            // left edge); from sm up a dropdown under the bell.
            <div
              data-testid="notifications-panel"
              className="fixed inset-x-0 top-16 z-50 flex max-h-[calc(100dvh-4rem)] flex-col overflow-hidden border-y border-neutral-100 bg-white pb-[env(safe-area-inset-bottom)] shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:max-h-none sm:w-96 sm:rounded-2xl sm:border sm:pb-0"
            >
              <div className="flex items-center justify-between gap-2 border-b border-neutral-100 px-4 py-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-semibold text-neutral-900">
                    {t("header.notificationsLabel")}
                  </span>
                  {unreadCount > 0 && (
                    <span className="min-w-5 rounded-full bg-brand-800 px-1.5 text-center text-xs font-semibold leading-5 text-white">
                      {unreadCount}
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllAsRead}
                    className="inline-flex min-h-11 sm:min-h-0 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium text-brand-800 transition-colors hover:bg-brand-50 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    {t("notifications.markAllReadShort")}
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-100 text-neutral-500">
                    <BellOff className="h-5 w-5" strokeWidth={1.8} />
                  </span>
                  <p className="text-sm text-neutral-500">{t("header.noNotifications")}</p>
                </div>
              ) : (
                <div data-testid="notifications-list" className="min-h-0 flex-1 divide-y divide-neutral-50 overflow-y-auto sm:max-h-[22rem] sm:flex-none">
                  {notifications.slice(0, DROPDOWN_LIMIT).map((notification) => (
                    <NotificationItem
                      key={notification.id}
                      notification={notification}
                      compact
                      onNavigate={() => setIsNotifOpen(false)}
                    />
                  ))}
                </div>
              )}

              <Link
                to="/notifications"
                onClick={() => setIsNotifOpen(false)}
                className="group flex items-center justify-center gap-1 border-t border-neutral-100 bg-neutral-50/60 p-3 text-sm font-semibold text-brand-800 transition-colors hover:bg-brand-50 focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-brand-300"
              >
                {t("header.viewAllNotifications")}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          )}
        </div>

        <div className="relative sm:ml-1" ref={profileRef}>
          <button
            ref={profileButtonRef}
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            aria-expanded={isDropdownOpen}
            // Below md only the 36 px avatar shows, so p-1 makes it a 44 px target.
            className="flex items-center gap-2 p-1 md:pr-2 rounded-full hover:bg-neutral-100 transition-colors cursor-pointer focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
          >
            <UserAvatar avatarUrl={avatarUrl} initials={initials} alt={displayName} className="h-9 w-9 text-sm" />
            <span className="hidden md:flex flex-col items-start leading-tight">
              <span className="text-sm font-medium text-neutral-800">{displayName}</span>
              <span className="text-xs text-neutral-500">{roleLabel}</span>
            </span>
            <ChevronDown
              className={`hidden md:block h-4 w-4 text-neutral-500 transition-transform ${
                isDropdownOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {isDropdownOpen && (
            <div className="absolute right-0 top-full mt-2 w-56 bg-white border border-neutral-100 rounded-xl shadow-lg z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-100">
                <p className="font-semibold text-neutral-800 truncate">{displayName}</p>
                <p className="text-sm text-neutral-500 truncate">{user?.email}</p>
              </div>
              <Link
                to="/my-profile"
                className="flex min-h-11 items-center gap-2 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 md:min-h-0 focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-brand-300"
                onClick={() => setIsDropdownOpen(false)}
              >
                <UserRound className="h-4 w-4" />
                {t("sidebar.myProfile")}
              </Link>
              <button
                onClick={handleLogout}
                className="w-full flex min-h-11 items-center gap-2 text-left px-4 py-2.5 text-sm text-danger-700 hover:bg-danger-50 cursor-pointer md:min-h-0 focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-brand-300"
              >
                <LogOut className="h-4 w-4" />
                {t("header.logout")}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default Header;
