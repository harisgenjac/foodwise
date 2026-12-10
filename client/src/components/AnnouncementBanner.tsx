import { useEffect, useLayoutEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { ChevronDown, Megaphone, X } from "lucide-react";
import api from "../api/axios.js";
import { useAuth } from "../context/AuthContext.js";
import { useAppConfig } from "../hooks/useAppConfig.js";
import { hasBottomNav } from "./navigation/bottomNavItems.js";
import type { Announcement } from "../types/index.js";

// Active platform announcements for stores and restaurants, in the interface language (English
// falls back to Bosnian). Dismissing hides one for this user only. On the demo site (where the
// seeded "Dobro došli u demo" is usually the only one) they float as cards over the page instead of
// sitting in the page flow above the content.
function AnnouncementBanner() {
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  const { demoMode } = useAppConfig();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  // A company headquarters gets the store announcements too.
  const isBusiness = user?.role === "STORE" || user?.role === "RESTAURANT" || user?.role === "COMPANY";

  useEffect(() => {
    if (!isBusiness) return;
    api
      .get("/announcements/active")
      .then((response) => setAnnouncements(response.data.announcements))
      .catch((err) => console.error("Error loading announcements:", err));
  }, [isBusiness]);

  const dismiss = (id: number) => {
    setAnnouncements((current) => current.filter((announcement) => announcement.id !== id));
    // It stays hidden for now; without the server's record it comes back on the next load.
    api.post(`/announcements/${id}/dismiss`).catch((err) => {
      console.error("Error dismissing announcement:", err);
      toast.error(t("announcements.dismissError"));
    });
  };

  if (!isBusiness || announcements.length === 0) return null;

  const english = i18n.language === "en";
  const items = announcements.map((announcement) => {
    const useEnglish = english && announcement.title_en && announcement.body_en;
    return {
      id: announcement.id,
      title: (useEnglish ? announcement.title_en : announcement.title_bs) ?? "",
      body: (useEnglish ? announcement.body_en : announcement.body_bs) ?? "",
    };
  });

  if (demoMode) {
    // Fixed, so nothing moves when it shows or goes. Below md: 16 px from the screen's sides and
    // 12 px above the bottom bar (for the roles that have one); from sm at most 360 px wide on the
    // right; from md (no bottom bar) in the bottom-right corner, 24 px from the edges. Only the cards
    // take clicks, the gaps let them through.
    const bottom = hasBottomNav(user?.role)
      ? "bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom)+12px)]"
      : "bottom-[calc(1rem+env(safe-area-inset-bottom))]";
    return (
      <div
        data-testid="announcement-float"
        className={`pointer-events-none fixed inset-x-4 z-40 flex flex-col gap-2 ${bottom} sm:left-auto sm:w-[360px] md:right-6 md:bottom-6`}
      >
        {items.map((item) => (
          <AnnouncementCard key={item.id} title={item.title} body={item.body} onDismiss={() => dismiss(item.id)} />
        ))}
      </div>
    );
  }

  return (
    <div className="mx-auto mb-3 max-w-5xl space-y-2 sm:mb-6 sm:space-y-3">
      {items.map((item) => (
        <AnnouncementItem key={item.id} title={item.title} body={item.body} onDismiss={() => dismiss(item.id)} />
      ))}
    </div>
  );
}

// The floating card on the demo site: a white card with a lime megaphone tile, the title, the text
// and a 44 px close button. role="status" (read out politely, never takes focus); it fades and
// slides up into place when it appears, without motion for users who turn animations off.
function AnnouncementCard({ title, body, onDismiss }: { title: string; body: string; onDismiss: () => void }) {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      className="pointer-events-auto flex items-start gap-3 rounded-[18px] bg-white py-3 pr-1 pl-3 shadow-[0_12px_32px_rgba(28,25,23,0.16)] ring-1 ring-black/5 transition duration-300 ease-out starting:translate-y-3 starting:opacity-0 motion-reduce:transition-none"
    >
      {/* lime-100 */}
      <span aria-hidden="true" className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECFCCB] text-brand-800">
        <Megaphone className="h-[18px] w-[18px]" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1 py-0.5">
        <p className="text-sm leading-snug font-extrabold text-brand-900">{title}</p>
        <p className="mt-0.5 text-[13px] leading-[1.45] whitespace-pre-line text-neutral-700">{body}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t("announcements.close")}
        title={t("announcements.close")}
        className="-my-1 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-brand-800"
      >
        <X className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
    </div>
  );
}

// Below sm it is compact: no icon, the label only for screen readers, the title on one line and
// the text cut to two lines, with a "Show all" chevron next to the close button when it is longer.
// From sm up it shows everything.
function AnnouncementItem({ title, body, onDismiss }: { title: string; body: string; onDismiss: () => void }) {
  const { t } = useTranslation();
  const bodyRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [cut, setCut] = useState(false);

  // Whether the two-line clamp hides part of the text (only below sm, where the clamp applies).
  useLayoutEffect(() => {
    const measure = () => {
      const el = bodyRef.current;
      if (el && !expanded) setCut(el.scrollHeight > el.clientHeight + 1);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [body, expanded]);

  return (
    <div role="status" className="flex items-start gap-3 rounded-2xl border border-info-100 bg-info-50 px-3 py-2.5 sm:p-4">
      <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-info-700 shadow-sm sm:flex">
        <Megaphone className="h-5 w-5" strokeWidth={1.8} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="sr-only text-xs font-semibold uppercase tracking-wider text-info-700 sm:not-sr-only">
          {t("announcements.label")}
        </p>
        <p className="flex items-center gap-1.5 font-semibold text-info-950 sm:mt-0.5 sm:block">
          <Megaphone className="h-4 w-4 shrink-0 text-info-700 sm:hidden" strokeWidth={1.8} aria-hidden="true" />
          <span className="truncate sm:whitespace-normal">{title}</span>
        </p>
        <p
          ref={bodyRef}
          className={`mt-0.5 whitespace-pre-line text-sm text-info-900 ${expanded ? "" : "line-clamp-2 sm:line-clamp-none"}`}
        >
          {body}
        </p>
      </div>
      <div className="-mr-1.5 -mt-1.5 flex shrink-0 sm:m-0">
        {(cut || expanded) && (
          <button
            type="button"
            onClick={() => setExpanded((open) => !open)}
            aria-expanded={expanded}
            aria-label={t(expanded ? "announcements.showLess" : "announcements.showMore")}
            title={t(expanded ? "announcements.showLess" : "announcements.showMore")}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-info-700 transition-colors hover:bg-info-100 hover:text-info-700 sm:hidden"
          >
            <ChevronDown className={`h-5 w-5 transition-transform ${expanded ? "rotate-180" : ""}`} />
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t("announcements.dismiss")}
          title={t("announcements.dismiss")}
          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-info-700 transition-colors hover:bg-info-100 hover:text-info-700 sm:h-auto sm:w-auto sm:p-1.5"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export default AnnouncementBanner;
