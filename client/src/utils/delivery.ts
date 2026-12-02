import type { TFunction } from "i18next";

// Delivery times as the restaurant sees them: the local hour and minute ("12:40").
export function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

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
