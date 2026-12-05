import type { TFunction } from "i18next";
import type { Order } from "../types/index.js";
import { deliveryFailedBeforePickup, formatAmount, openDeliveryFailed } from "./orders.js";
import { preparedLines } from "./preparation.js";
import { formatDate } from "./format.js";

// Predaja (design/handover/): helpers for the store's handover of today's ready orders.

// The typed code as the stored one: without "#", spaces and case ("#k7" → "K7").
export const normalizeCode = (value: string) => value.replace(/[#\s]/g, "").toUpperCase();

// Matching starts from this many characters, so one letter does not light up half the list.
export const MIN_CODE_LENGTH = 2;

// The orders whose code starts with the typed text; none below MIN_CODE_LENGTH characters.
export const matchingOrders = <T extends Pick<Order, "code">>(orders: T[], typed: string): T[] => {
  const code = normalizeCode(typed);
  if (code.length < MIN_CODE_LENGTH) return [];
  return orders.filter((order) => order.code.startsWith(code));
};

export const isDelivery = (order: Pick<Order, "fulfilment_method">) => order.fulfilment_method === "DELIVERY";

// On Danas: marked ready in Priprema and still at the store. The today scope also holds orders in
// preparation and delivery orders whose delivery failed before the pickup (the restaurant decides
// what happens next, the store cannot act): both are left out.
export const readyForHandover = (order: Order) => !!order.prepared_at && !deliveryFailedBeforePickup(order);

// When the other side comes: a delivery's courier at its current estimate, else the pickup time.
export const arrivalTime = (order: Pick<Order, "fulfilment_method" | "pickup_at" | "delivery">) =>
  (isDelivery(order) && order.delivery?.estimated_pickup_at) || order.pickup_at;

export const byArrival = <T extends Pick<Order, "id" | "fulfilment_method" | "pickup_at" | "delivery">>(a: T, b: T) =>
  new Date(arrivalTime(a)).getTime() - new Date(arrivalTime(b)).getTime() || a.id - b.id;

// Under the row's time: "za 3 h 47 min", "za 12 min", "sada", and once the time passed its date
// ("05.12.2026.", next to the time above it) instead of a count back (there is no late state: a
// missed pickup is cancelled at midnight).
export const relativeTimeText = (time: string, now: number, t: TFunction) => {
  const minutes = Math.round((new Date(time).getTime() - now) / 60_000);
  if (minutes === 0) return t("handover.now");
  if (minutes < 0) return formatDate(time);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return t("handover.inMinutes", { minutes: rest });
  return rest === 0 ? t("handover.inHours", { hours }) : t("handover.inHoursMinutes", { hours, minutes: rest });
};

export type HandoverStatus = "pickedUp" | "courierPickedUp" | "delivered" | "deliveryFailed";

// Predano: the restaurant picked it up, the courier has it, the courier delivered it, or the courier
// had it and could not deliver it.
export const handoverStatus = (order: Pick<Order, "status" | "fulfilment_method" | "delivery">): HandoverStatus => {
  if (!isDelivery(order)) return "pickedUp";
  if (openDeliveryFailed(order)) return "deliveryFailed";
  return order.status === "Completed" ? "delivered" : "courierPickedUp";
};

// "03.12.2026. 10:51" and "15:00" (24-hour clock): the shared formatters (utils/format).
export { formatDateTime as formatDotDateTime, formatTime as formatClock } from "./format.js";

// "Kroasani 3 pak + još 1": the first accepted product and how many more.
export const productsSummary = (order: Pick<Order, "items">, t: TFunction) => {
  const [first, ...rest] = preparedLines(order);
  if (!first) return "";
  const head = `${first.product_name} ${formatAmount(first.quantity, first.unit)}`;
  return rest.length > 0 ? t("handover.moreItems", { first: head, count: rest.length }) : head;
};
