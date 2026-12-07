import { createContext, useCallback, useContext, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import api from "../api/axios.js";
import { useLiveEvents } from "./LiveEventsContext.js";

export type NotificationType =
  // Orders, linked by order_id (one notification per order event).
  | "ORDER_CREATED"
  | "ORDER_CANCELLED"
  | "ORDER_ACCEPTED"
  | "ORDER_PARTIALLY_ACCEPTED"
  | "ORDER_REJECTED"
  | "ORDER_AUTO_REJECTED"
  | "ORDER_COMPLETED"
  | "ORDER_PICKUP_MISSED"
  | "ORDER_AUTO_CANCELLED_NOT_PICKED_UP"
  | "ORDER_PICKUP_TODAY"
  | "ORDER_ITEMS_EXPIRED"
  | "ORDER_EXPIRED"
  | "ORDER_ITEMS_REMOVED"
  | "ORDER_CANCELLED_BY_ADMIN"
  | "ORDER_CANCELLED_STORE_CLOSED"
  | "DELIVERY_FAILED"
  | "DELIVERY_FAILED_AFTER_PICKUP"
  | "DELIVERY_DELIVERED"
  | "ORDER_SWITCHED_TO_PICKUP"
  | "ORDER_CANCELLED_DELIVERY_FAILED"
  // Problem reports: to admins (REPORTED), to the restaurant (a reply, a resolution).
  | "ORDER_PROBLEM_REPORTED"
  | "ORDER_PROBLEM_REPLIED"
  | "ORDER_PROBLEM_RESOLVED"
  | "PRODUCT_EXPIRED"
  | "PRODUCT_SOLD_OUT"
  | "PRODUCT_EXPIRING_SOON"
  | "PRODUCT_REMOVED_BY_ADMIN"
  | "DONATION_REMOVED_BY_ADMIN"
  | "BRANCH_BLOCKED"
  | "BRANCH_UNBLOCKED"
  | "BRANCH_DEACTIVATED"
  | "BRANCH_REACTIVATED"
  | "PLATFORM_ANNOUNCEMENT"
  | "CREDIT_REQUEST_CREATED"
  | "CREDIT_REQUEST_APPROVED"
  | "CREDIT_REQUEST_REJECTED"
  | "CREDIT_RENEWAL_CREATED"
  | "CREDIT_REQUEST_EXPIRED"
  | "CREDIT_RENEWAL_SKIPPED"
  // A branch's credits, to its headquarters (linked to the branch) and to the branch.
  | "BRANCH_TOPUP_REQUESTED"
  | "BRANCH_CREDIT_REQUEST_APPROVED"
  | "BRANCH_CREDIT_REQUEST_REJECTED"
  | "BRANCH_CREDIT_REQUEST_EXPIRED"
  | "CREDIT_TOPUP_COMPANY_APPROVED"
  | "CREDIT_TOPUP_COMPANY_REJECTED"
  | "PASSWORD_CHANGED"
  | "REPORT_READY";

export interface Notification {
  id: number;
  user_id: number;
  // null for notifications created before types existed; those show `message` as is.
  type: NotificationType | null;
  // English fallback; the UI translates by `type`.
  message: string;
  is_read: boolean;
  created_at: string;
  product_id: number | null;
  donation_id?: number | null;
  // Free text from the server, shown after the translated text (an admin's reason).
  details?: string | null;
  // Platform announcements: the title in both languages (English may be missing).
  announcement_id?: number | null;
  announcement_title_bs?: string | null;
  announcement_title_en?: string | null;
  // Credit requests: the type, the credits of its plan or package and who asked (admins).
  credit_request_id?: number | null;
  credit_request_type?: "SUBSCRIPTION" | "TOPUP" | null;
  credit_amount?: number | null;
  credit_requester?: string | null;
  // The requester's company (a branch), for "Zornik d.o.o. → Zornik Tuzla".
  credit_company?: string | null;
  // A company headquarters' notifications about one of its branches: the branch and its name.
  branch_id?: number | null;
  branch_name?: string | null;
  // An order's notifications: its code (shown as #K7PM), item count and the two parties.
  order_id?: number | null;
  order_code?: string | null;
  order_item_count?: number | null;
  order_store_name?: string | null;
  order_restaurant_name?: string | null;
  // The product's name, or the donation's for donation notifications.
  product_name: string | null;
  unit: string | null;
}

interface NotificationsContextType {
  notifications: Notification[];
  unreadCount: number;
  loading: boolean;
  markAsRead: (notification: Notification) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (notification: Notification) => Promise<void>;
  deleteRead: () => Promise<void>;
}

const POLL_INTERVAL_MS = 50000;

const NotificationsContext = createContext<NotificationsContextType | undefined>(undefined);

// One shared notification state for the header bell and the notifications page.
// `enabled` false skips loading (a user who must first replace a temporary password).
export const NotificationsProvider = ({
  children,
  enabled = true,
}: {
  children: React.ReactNode;
  enabled?: boolean;
}) => {
  const { t } = useTranslation();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = useCallback(async () => {
    try {
      const response = await api.get("/notifications");
      setNotifications(response.data.notifications);
      setUnreadCount(response.data.unreadCount);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    fetchNotifications();
    // No polling while the tab is hidden: a forgotten background tab would otherwise keep the server
    // and its database awake all night. Coming back to the tab loads them at once.
    const intervalId = setInterval(() => {
      if (document.visibilityState !== "hidden") void fetchNotifications();
    }, POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void fetchNotifications();
    };
    window.addEventListener("focus", fetchNotifications);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener("focus", fetchNotifications);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchNotifications, enabled]);

  // A new notification arrives live; the polling above stays as a fallback for a stream that
  // cannot be kept open (a proxy that cuts it).
  useLiveEvents((event) => {
    if (enabled && (event.kind === "notification" || event.kind === "resync")) fetchNotifications();
  });

  // The updates below are applied optimistically; on failure a toast says so and the list is reloaded from the server.
  const markAsRead = async (notification: Notification) => {
    if (notification.is_read) return;
    setNotifications((prev) =>
      prev.map((n) => (n.id === notification.id ? { ...n, is_read: true } : n)),
    );
    setUnreadCount((count) => Math.max(0, count - 1));
    try {
      await api.patch(`/notifications/${notification.id}/read`);
    } catch (err) {
      console.error(err);
      toast.error(t("notifications.actionError"));
      fetchNotifications();
    }
  };

  const markAllAsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    try {
      await api.patch("/notifications/read-all");
    } catch (err) {
      console.error(err);
      toast.error(t("notifications.actionError"));
      fetchNotifications();
    }
  };

  const deleteNotification = async (notification: Notification) => {
    setNotifications((prev) => prev.filter((n) => n.id !== notification.id));
    if (!notification.is_read) setUnreadCount((count) => Math.max(0, count - 1));
    try {
      await api.delete(`/notifications/${notification.id}`);
    } catch (err) {
      console.error(err);
      toast.error(t("notifications.actionError"));
      fetchNotifications();
    }
  };

  const deleteRead = async () => {
    setNotifications((prev) => prev.filter((n) => !n.is_read));
    try {
      await api.delete("/notifications/read");
      // The list is capped, so older unread ones may now fit in it.
      fetchNotifications();
    } catch (err) {
      console.error(err);
      toast.error(t("notifications.actionError"));
      fetchNotifications();
    }
  };

  return (
    <NotificationsContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        deleteRead,
      }}
    >
      {children}
    </NotificationsContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error("useNotifications mora biti korišten unutar NotificationsProvider-a.");
  }
  return context;
};
