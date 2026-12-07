import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRight, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext.js";
import { useNotifications } from "../../context/NotificationsContext.js";
import type { Notification } from "../../context/NotificationsContext.js";
import TipButton from "../common/TipButton.js";
import { ICON_BUTTON } from "../common/buttonStyles.js";
import {
  formatRelativeTime,
  getNotificationLink,
  getNotificationMeta,
  getNotificationText,
} from "../../utils/notifications.js";

interface NotificationItemProps {
  notification: Notification;
  // Smaller rows for the header dropdown.
  compact?: boolean;
  // Called after a click, before navigating (e.g. to close the dropdown).
  onNavigate?: () => void;
}

function NotificationItem({ notification, compact = false, onNavigate }: NotificationItemProps) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { markAsRead, deleteNotification } = useNotifications();
  const navigate = useNavigate();
  const { icon: Icon, style } = getNotificationMeta(notification);
  const unread = !notification.is_read;
  const text = getNotificationText(notification, t, i18n.language);
  const time = formatRelativeTime(notification.created_at, t, i18n.language);

  const handleClick = () => {
    markAsRead(notification);
    onNavigate?.();
    navigate(getNotificationLink(notification, user?.role));
  };

  // The Notifications page's row, inside the day's card: unread rows have a green bar on the left,
  // bold text and a "Novo" pill (not only a colour); the delete button is always visible, with the
  // white tooltip.
  if (!compact) {
    return (
      <div data-testid="notification-row" data-unread={unread} className={`relative flex items-start gap-2 pr-3 sm:pr-4 ${unread ? "bg-brand-50/40" : ""}`}>
        {unread && <span aria-hidden className="absolute inset-y-3 left-0 w-1 rounded-r-full bg-brand-800" />}
        <button
          type="button"
          onClick={handleClick}
          className="group flex min-w-0 flex-1 cursor-pointer items-start gap-3.5 rounded-2xl py-4 pl-5 text-left focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-brand-300 sm:pl-6"
        >
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${style}`}>
            <Icon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className={`block line-clamp-2 text-[15px] leading-snug ${unread ? "font-bold text-neutral-900" : "text-neutral-700"}`}>
              {text}
            </span>
            <span className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-neutral-500">
              {unread && (
                <span className="inline-flex h-[22px] items-center rounded-full bg-brand-800 px-2 text-[11px] font-extrabold tracking-wide text-white uppercase">
                  {t("notifications.newBadge")}
                </span>
              )}
              {time}
            </span>
          </span>
          <ChevronRight
            className="mt-3.5 h-4 w-4 shrink-0 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-800"
            aria-hidden="true"
          />
        </button>
        <span className="mt-4 shrink-0">
          <TipButton label={t("notifications.delete")} onClick={() => deleteNotification(notification)} className={ICON_BUTTON}>
            <X className="h-[18px] w-[18px]" aria-hidden="true" />
          </TipButton>
        </span>
      </div>
    );
  }

  // The header dropdown's row.
  return (
    <div className={`group relative flex items-start transition-colors hover:bg-neutral-50 ${unread ? "bg-brand-50/50" : ""}`}>
      <button type="button" onClick={handleClick} className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 px-4 py-3 pr-10 text-left">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${style}`}>
          <Icon className="h-4 w-4" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block line-clamp-2 text-sm ${unread ? "font-semibold text-neutral-900" : "text-neutral-600"}`}>{text}</span>
          <span className={`mt-1 block text-xs ${unread ? "text-brand-800" : "text-neutral-500"}`}>{time}</span>
        </span>
      </button>

      {unread && (
        <span aria-hidden className="absolute top-4 right-4 h-2 w-2 rounded-full bg-brand-800 transition-opacity group-hover:opacity-0" />
      )}

      <button
        type="button"
        onClick={() => deleteNotification(notification)}
        aria-label={t("notifications.delete")}
        title={t("notifications.delete")}
        className="absolute top-2.5 right-2 cursor-pointer rounded-full p-1.5 text-neutral-500 opacity-0 transition-all hover:bg-danger-50 hover:text-danger-700 focus:opacity-100 group-hover:opacity-100"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export default NotificationItem;
