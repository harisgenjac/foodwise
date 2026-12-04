import type { TFunction } from "i18next";

// Delivery times as the restaurant sees them: the local hour and minute ("12:40").
import { formatTime } from "./format.js";
export const formatClock = formatTime;

// A delivery order's mode where the order shows its delivery: "Standardna dostava" or "Zakazano za
// 16:00"; null for a pickup order.
export function deliveryModeText(
  order: { fulfilment_method: string; delivery_mode?: string | null; delivery_time?: string | null },
  t: TFunction,
): string | null {
  if (order.fulfilment_method !== "DELIVERY" || !order.delivery_mode) return null;
  if (order.delivery_mode === "SCHEDULED" && order.delivery_time) {
    return t("orders.delivery.scheduledAt", { time: formatClock(order.delivery_time) });
  }
  return t("orders.delivery.standard");
}
