import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Bell, BellOff, CheckCheck, Trash2 } from "lucide-react";
import LoadingSpinner from "../components/LoadingSpinner.js";
import PageHeader from "../components/common/PageHeader.js";
import EmptyCard from "../components/common/EmptyCard.js";
import Tabs from "../components/common/Tabs.js";
import { BUTTON_DANGER, BUTTON_SECONDARY } from "../components/common/buttonStyles.js";
import NotificationItem from "../components/notifications/NotificationItem.js";
import ConfirmModal from "../components/common/ConfirmModal.js";
import { useNotifications } from "../context/NotificationsContext.js";
import type { Notification } from "../context/NotificationsContext.js";
import { getNotificationGroup } from "../utils/notifications.js";
import type { NotificationGroup } from "../utils/notifications.js";

type Filter = "all" | "unread";

const GROUP_ORDER: NotificationGroup[] = ["today", "yesterday", "earlier"];

// The redesigned pages' card (EmptyCard, FilterBar).
const CARD =
  "overflow-hidden rounded-[20px] border border-[#EEEDEB] bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)]";

function NotificationsPage() {
  const { notifications, unreadCount, loading, markAllAsRead, deleteRead } = useNotifications();
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>("all");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  if (loading) {
    return <LoadingSpinner />;
  }

  const visible = filter === "unread" ? notifications.filter((n) => !n.is_read) : notifications;
  const groups = GROUP_ORDER.map((group) => ({
    group,
    items: visible.filter((n) => getNotificationGroup(n.created_at) === group),
  })).filter(({ items }) => items.length > 0);
  const hasRead = notifications.some((n) => n.is_read);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 pb-16">
      {/* The title block, and the page's actions on the right (under it on phones). */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          icon={Bell}
          title={t("notifications.title")}
          subtitle={t("notifications.subtitle")}
          count={unreadCount > 0 ? t("notifications.unreadCount", { count: unreadCount }) : undefined}
          countTestId="notifications-unread-count"
          className="min-w-0 flex-[1_1_320px]"
        />
        {(unreadCount > 0 || hasRead) && (
          <div className="flex flex-wrap gap-2.5">
            {unreadCount > 0 && (
              <button type="button" onClick={markAllAsRead} className={BUTTON_SECONDARY}>
                <CheckCheck className="h-[18px] w-[18px]" aria-hidden="true" />
                {t("notifications.markAllRead")}
              </button>
            )}
            {hasRead && (
              <button type="button" onClick={() => setConfirmingDelete(true)} className={BUTTON_DANGER}>
                <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
                {t("notifications.deleteRead")}
              </button>
            )}
          </div>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyCard
          icon={BellOff}
          title={t("notifications.noNotificationsTitle")}
          text={t("notifications.noNotificationsSubtitle")}
          testId="notifications-empty"
        />
      ) : (
        <>
          <Tabs
            tabs={[
              { key: "all", label: t("notifications.all") },
              { key: "unread", label: t("notifications.unread"), count: unreadCount || undefined },
            ]}
            active={filter}
            onChange={setFilter}
            label={t("notifications.title")}
            idPrefix="notifications"
          />

          <div role="tabpanel" id={`notifications-panel-${filter}`} aria-labelledby={`notifications-tab-${filter}`} className="flex flex-col gap-6">
            {groups.length === 0 ? (
              <EmptyCard
                icon={CheckCheck}
                title={t("notifications.allReadTitle")}
                text={t("notifications.allReadSubtitle")}
                testId="notifications-all-read"
              />
            ) : (
              groups.map(({ group, items }) => (
                <NotificationSection key={group} group={group} items={items} />
              ))
            )}
          </div>
        </>
      )}

      {confirmingDelete && (
        // The list updates at once (optimistic), so the dialog closes before the request ends.
        <ConfirmModal
          variant="danger"
          icon={Trash2}
          title={t("notifications.deleteReadConfirmation")}
          message={t("notifications.deleteReadConfirmationText")}
          confirmLabel={t("notifications.deleteRead")}
          busy={false}
          onConfirm={() => {
            setConfirmingDelete(false);
            deleteRead();
          }}
          onClose={() => setConfirmingDelete(false)}
        />
      )}
    </div>
  );
}

// One day group (Danas / Jučer / Ranije): its title and the rows in one card.
function NotificationSection({ group, items }: { group: NotificationGroup; items: Notification[] }) {
  const { t } = useTranslation();
  const headingId = `notifications-group-${group}`;
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-2.5 px-1 text-[13px] font-extrabold tracking-wide text-neutral-600 uppercase">
        {t(`notifications.groups.${group}`)}
      </h2>
      <ul className={`${CARD} divide-y divide-[#EEEDEB]`}>
        {items.map((notification) => (
          <li key={notification.id}>
            <NotificationItem notification={notification} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default NotificationsPage;
