import type { TFunction } from "i18next";
import type { Order } from "../types/index.js";
import { deliveryFailedBeforePickup, formatAmount } from "./orders.js";
import { preparedLines } from "./preparation.js";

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

// "za 3 h 47 min", "za 12 min", "sada", or "prije 20 min" once the time passed (there is no late
// state: a missed pickup is cancelled at midnight).
export const relativeTimeText = (time: string, now: number, t: TFunction) => {
  const minutes = Math.round((new Date(time).getTime() - now) / 60_000);
  if (minutes === 0) return t("handover.now");
  const past = minutes < 0;
  const total = Math.abs(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  const prefix = past ? "handover.ago" : "handover.in";
  if (hours === 0) return t(`${prefix}Minutes`, { minutes: rest });
  return rest === 0 ? t(`${prefix}Hours`, { hours }) : t(`${prefix}HoursMinutes`, { hours, minutes: rest });
};

export type HandoverStatus = "pickedUp" | "courierPickedUp" | "delivered";

// Predano: the restaurant picked it up, the courier has it, or the courier delivered it.
export const handoverStatus = (order: Pick<Order, "status" | "fulfilment_method">): HandoverStatus => {
  if (!isDelivery(order)) return "pickedUp";
  return order.status === "Completed" ? "delivered" : "courierPickedUp";
};

// "03.12.2026. 10:51" (24-hour clock).
export const formatDotDateTime = (value: string) => {
  const date = new Date(value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}. ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

// "15:00" (24-hour clock).
export const formatClock = (value: string) => {
  const date = new Date(value);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
};

// "Kroasani 3 pak + još 1": the first accepted product and how many more.
export const productsSummary = (order: Pick<Order, "items">, t: TFunction) => {
  const [first, ...rest] = preparedLines(order);
  if (!first) return "";
  const head = `${first.product_name} ${formatAmount(first.quantity, first.unit)}`;
  return rest.length > 0 ? t("handover.moreItems", { first: head, count: rest.length }) : head;
};
