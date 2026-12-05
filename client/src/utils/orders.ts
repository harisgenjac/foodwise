import type { TFunction } from "i18next";
import type { ChangeReason, FulfilmentMethod, Order, OrderDelivery, OrderDetails, OrderItem, OrderStatus, SendChange } from "../types/index.js";

// The order's short code as people see it: "#K7PM". Unique only within a store, so it is always
// shown with the store's or the restaurant's name.
export const formatOrderCode = (code: string) => `#${code}`;

// Order and item statuses share these pills.
export const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  Pending: "bg-warning-50 text-warning-700",
  Confirmed: "bg-success-100 text-success-800",
  InDelivery: "bg-info-50 text-info-700",
  Completed: "bg-neutral-100 text-neutral-700",
  Rejected: "bg-danger-50 text-danger-700",
  Cancelled: "bg-danger-50 text-danger-700",
};

// An order's or item's status as people read it: a delivered delivery order is "Dostavljeno", not
// "Preuzeto" (both are Completed).
export const orderStatusLabel = (t: TFunction, status: OrderStatus, fulfilment?: FulfilmentMethod) =>
  status === "Completed" && fulfilment === "DELIVERY" ? t("orders.statusDelivered") : t(`orderStatus.${status}`);

// An open delivery order whose delivery failed or was cancelled, before the courier had the goods
// (still Confirmed) or after (still InDelivery). The stored status stays; only the pill says so.
export const openDeliveryFailed = (order: Pick<Order, "status" | "fulfilment_method" | "delivery">) =>
  (order.status === "Confirmed" || order.status === "InDelivery") &&
  order.fulfilment_method === "DELIVERY" &&
  (order.delivery?.status === "FAILED" || order.delivery?.status === "CANCELLED");

export const DELIVERY_FAILED_STYLE = "bg-danger-50 text-danger-700";

// The order's status pill on both sides, in lists and on the order pages: a failed delivery reads
// "Dostava nije uspjela" in red (until the restaurant or an admin closes the order).
export const orderPill = (t: TFunction, order: Pick<Order, "status" | "fulfilment_method" | "delivery">) =>
  openDeliveryFailed(order)
    ? { label: t("orders.statusDeliveryFailed"), className: DELIVERY_FAILED_STYLE }
    : { label: orderStatusLabel(t, order.status, order.fulfilment_method), className: ORDER_STATUS_STYLES[order.status] };

// What the order costs now: nothing once it was rejected or cancelled (its lines keep their amounts
// for the history), else the current total (the accepted one after the decision).
export const chargedTotal = (order: Pick<Order, "status" | "total">) =>
  order.status === "Rejected" || order.status === "Cancelled" ? "0.00" : order.total;

// The total differs from what was sent (a reduction, a rejection or a cancel): the sent one is then
// shown struck through.
export const totalChanged = (order: Pick<Order, "status" | "total" | "ordered_total">) =>
  Math.round(Number(chargedTotal(order)) * 100) !== Math.round(Number(order.ordered_total) * 100);

// A delivery order's money as the restaurant reads it everywhere (the cart, My orders, the order
// page): the products, the delivery (okvirno: the estimate sent with the order, until the store
// accepts and the delivery service sets the price; konačno: that price) and the two together. Null
// for a pickup, a rejected or cancelled order, a failed delivery (no courier is paid) and an order
// without any delivery price.
export interface DeliveryTotals {
  goods: number;
  fee: number;
  final: boolean;
  total: number;
}

export const deliveryTotals = (
  order: Pick<Order, "status" | "fulfilment_method" | "total" | "delivery" | "delivery_fee_estimate">,
): DeliveryTotals | null => {
  if (order.fulfilment_method !== "DELIVERY" || order.status === "Rejected" || order.status === "Cancelled") return null;
  const delivery = order.delivery ?? null;
  if (delivery && (delivery.status === "FAILED" || delivery.status === "CANCELLED")) return null;
  const price = delivery?.price ?? null;
  const fee = price ?? order.delivery_fee_estimate ?? null;
  if (fee === null) return null;
  const goods = Number(order.total);
  return { goods, fee: Number(fee), final: price !== null, total: goods + Number(fee) };
};

// "Proizvodi 10,00 KM · Dostava 3,50 KM (okvirno)", and with `withTotal` "· Ukupno 13,50 KM".
export const deliveryTotalsText = (totals: DeliveryTotals, t: TFunction, language: string, withTotal = true) =>
  t(withTotal ? "orders.totals.line" : "orders.totals.parts", {
    goods: formatPrice(totals.goods, language),
    fee: formatPrice(totals.fee, language),
    total: formatPrice(totals.total, language),
    kind: t(totals.final ? "orders.totals.final" : "orders.totals.estimate"),
  });

export const CHANGE_REASONS: ChangeReason[] = ["NOT_ENOUGH_STOCK", "QUALITY", "OTHER"];

// A note may be at most this long (orders.change_note).
export const MAX_CHANGE_NOTE = 300;

// Prices, quantities and order times come from the shared formatters (utils/format).
import { formatDateTime, formatPrice, formatQuantity } from "./format.js";
export const formatMoney = formatPrice;
export const formatAmount = formatQuantity;
export const formatOrderDateTime = formatDateTime;

// A time of day ("14:30"), always 24-hour.
export const TIME_OF_DAY: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
// A line the store rejected or that was cancelled: it no longer counts.
export const isDropped = (item: Pick<OrderItem, "status">) => item.status === "Rejected" || item.status === "Cancelled";

// A line the store accepted with less than ordered.
export const isReduced = (item: Pick<OrderItem, "status" | "quantity" | "ordered_quantity">) =>
  !isDropped(item) && Number(item.quantity) < Number(item.ordered_quantity);

// What a line costs now (nothing once dropped) and what it cost when sent.
export const lineTotal = (item: OrderItem) => (isDropped(item) ? 0 : Number(item.unit_price) * Number(item.quantity));
export const orderedLineTotal = (item: OrderItem) => Number(item.unit_price) * Number(item.ordered_quantity);

// The products of an order in one line: "Piletina 15 kg", "Piletina 15 kg + 2 više".
export const itemsSummary = (order: Pick<Order, "items">, t: TFunction) => {
  const [first, ...rest] = order.items;
  if (!first) return "";
  const head = `${first.product_name} ${formatAmount(first.quantity, first.unit)}`;
  return rest.length > 0 ? t("orders.moreItems", { first: head, count: rest.length }) : head;
};

// The reason of a changed line, in words: "nema dovoljno na stanju", or the store's own note.
export const changeReasonText = (item: Pick<OrderItem, "change_reason" | "change_note">, t: TFunction) => {
  if (!item.change_reason) return null;
  if (item.change_reason === "OTHER" && item.change_note) return item.change_note;
  return t(`orders.reasons.${item.change_reason}`);
};

// One change made at sending, for the confirmation step and the details:
// "Piletina: 15 kg umjesto 20 kg, nema više na stanju".
export const sendChangeText = (change: SendChange, t: TFunction) => {
  const values = {
    product: change.name,
    requested: formatAmount(change.requested, change.unit),
    sent: formatAmount(change.sent, change.unit),
    oldPrice: formatMoney(change.old_price),
    newPrice: formatMoney(change.new_price),
  };
  return t(`orders.sendChanges.${change.kind}`, values);
};

// The job rejected the order because the store did not answer in time: the only change to
// Rejected the system makes (expiry and cascades cancel).
export const autoRejected = (order: Pick<OrderDetails, "status" | "history">) =>
  order.status === "Rejected" &&
  order.history.some((entry) => entry.item_id === null && entry.to_status === "Rejected" && entry.source === "SYSTEM");

// No courier is coming and the goods are still at the store: the restaurant of an accepted
// delivery order then picks it up itself or cancels it (POST /orders/:id/switch-to-pickup,
// /cancel-failed-delivery).
export const deliveryFailedBeforePickup = (order: Pick<Order, "status" | "fulfilment_method" | "delivery">) =>
  order.status === "Confirmed" &&
  order.fulfilment_method === "DELIVERY" &&
  (order.delivery?.status === "FAILED" || order.delivery?.status === "CANCELLED") &&
  !order.delivery.picked_up_at;

// The orders.delivery.failure.<key> that says why a delivery failed or was cancelled:
// - an admin's cancel;
// - the delivery service's code (failure_code: NO_COURIER, OUT_OF_ZONE, CANCELLED_BY_SERVICE,
//   RECIPIENT_CLOSED, OTHER), except a failure after the pickup with a reason that only fits before
//   it (none, OTHER, NO_COURIER, OUT_OF_ZONE), which says the courier had the goods and could not
//   deliver them;
// - a delivery without a code (one that could not be booked, or from before the codes): our own
//   reason in failure_reason, else the general texts.
export const deliveryFailureKey = (delivery: OrderDelivery) => {
  if (delivery.status === "CANCELLED" && delivery.failure_reason === "CANCELLED_BY_ADMIN") return "admin";
  const code = delivery.failure_code ?? null;
  if (delivery.picked_up_at && (code === null || code === "OTHER" || code === "NO_COURIER" || code === "OUT_OF_ZONE")) {
    return "afterPickup";
  }
  if (code !== null) return code;
  if (delivery.status === "CANCELLED") return "cancelled";
  if (delivery.failure_reason === "OUT_OF_ZONE") return "OUT_OF_ZONE";
  // Without a price it was never created; with one, the courier failed.
  return delivery.price ? "courier" : "other";
};
