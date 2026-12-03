import type { TFunction } from "i18next";
import type { OrderDetails, OrderHistoryEntry, PreparedMarker } from "../types/index.js";
import { translateServerMessage } from "../i18n/serverMessages.js";
import { formatClock } from "./delivery.js";
import { formatDotDate } from "./expiry.js";
import { orderStatusLabel } from "./orders.js";

// The store's order page (design/store-order-details/): helpers for its tiles and its history.

// Whether the store marked the order ready in Priprema (for the courier, or for the restaurant's
// pickup).
export const isReadyForCourier = (order: Pick<OrderDetails, "prepared_at">) => Boolean(order.prepared_at);

// The Priprema marker rows of the history (not status changes): the server sends them to the store
// and the admin only.
const MARKER_KEYS: Record<PreparedMarker, string> = {
  Prepared: "storeOrderPage.history.prepared",
  Unprepared: "storeOrderPage.history.unprepared",
  TakenUnprepared: "storeOrderPage.history.takenUnprepared",
};

export const isPreparedMarker = (status: string): status is PreparedMarker => status in MARKER_KEYS;

export const preparedMarkerText = (marker: PreparedMarker, t: TFunction) => t(MARKER_KEYS[marker]);

// "03.12.2026., 19:19" (the tiles).
export const tileDateTime = (value: string) => `${formatDotDate(value)}, ${formatClock(value)}`;

// "03.12.2026. 19:19" (the history).
export const historyDateTime = (value: string) => `${formatDotDate(value)} ${formatClock(value)}`;

export interface StoreHistoryRow {
  key: string;
  text: string;
  reason: string | null;
  at: string;
}

// One status change in the store's words ("Prihvatili ste narudžbu", "Kurir je preuzeo robu"); an
// item's change, or one these words do not cover, keeps the general text with who made it.
const entryText = (entry: OrderHistoryEntry, order: OrderDetails, t: TFunction) => {
  if (isPreparedMarker(entry.to_status)) return preparedMarkerText(entry.to_status, t);
  const who = t(`orders.history.sources.${entry.source}`);
  const status = orderStatusLabel(t, entry.to_status, order.fulfilment_method);
  if (entry.item_id !== null) return t("orders.history.item", { product: entry.product_name ?? "", status, who });
  if (entry.from_status === null) return t("orders.history.created", { who });
  if (entry.from_status === "Pending" && entry.to_status === "Confirmed" && entry.source === "STORE") {
    return t(order.is_partial ? "storeOrderPage.history.acceptedPartly" : "storeOrderPage.history.accepted");
  }
  if (entry.to_status === "Rejected" && entry.source === "STORE") return t("storeOrderPage.history.rejected");
  if (entry.to_status === "Rejected" && entry.source === "SYSTEM") return t("storeOrderPage.history.autoRejected");
  if (entry.to_status === "InDelivery") return t("storeOrderPage.history.pickedUp");
  if (entry.to_status === "Completed") {
    return t(order.fulfilment_method === "DELIVERY" ? "storeOrderPage.history.delivered" : "storeOrderPage.history.collected");
  }
  if (entry.to_status === "Cancelled") return t(`storeOrderPage.history.cancelled.${entry.source}`);
  return t("orders.history.order", { status, who });
};

// The order's history for the store, oldest first: the status changes and, for a delivery, when the
// courier was assigned (display only, from the delivery's data).
export const storeHistory = (order: OrderDetails, t: TFunction): StoreHistoryRow[] => {
  const rows: StoreHistoryRow[] = order.history.map((entry) => ({
    key: `h${entry.id}`,
    text: entryText(entry, order, t),
    // An admin's reason, or the system's (a missed pickup), which is a server text.
    reason: entry.reason ? translateServerMessage(entry.reason) : null,
    at: entry.created_at,
  }));
  const assignedAt = order.delivery?.courier_assigned_at ?? order.steps?.courier_assigned_at ?? null;
  if (order.fulfilment_method === "DELIVERY" && assignedAt && order.delivery?.courier_name) {
    rows.push({
      key: "courier-assigned",
      text: t("storeOrderPage.history.courierAssigned", { name: order.delivery.courier_name }),
      reason: null,
      at: assignedAt,
    });
  }
  // A stable sort keeps the server's order for rows at the same time.
  return rows.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
};
