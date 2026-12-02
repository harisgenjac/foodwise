import type { PoolClient } from "pg";
import { HttpError } from "../../utils/httpError.js";
import { isValidDateTime } from "../../utils/dates.js";
import { checkTodayTime } from "../../utils/todayTime.js";
import type { Schedule } from "../../utils/schedule.js";
import type { DeliveryMode } from "../../delivery/types.js";
import { parseId, parseNumber } from "../../utils/params.js";
import { createNotification } from "../../utils/notifications.js";
import { freeQuantity, sellableProduct } from "../stock.js";
import { formatOrderCode, insertOrder, type NewOrderDelivery, type OrderRow } from "./codes.js";
import { recordOrderCreated } from "./status.js";
import { ordersPaused, STORE_PAUSED_ERROR } from "../../utils/orderSettings.js";
import { deliveryAddressText, quoteDelivery } from "../deliveryQuote.js";

// Sending an order (docs/product.md): one transaction with the stock protection,
// where accepting partial fulfilment already applies to what can be sent.

// At most this many Pending orders per restaurant across all stores (without credits nothing
// else stops a restaurant from flooding stores with orders).
export const MAX_PENDING_ORDERS = 10;
// Lines per order (and per cart).
export const MAX_ORDER_ITEMS = 30;
// The first key of the restaurant's transaction-scoped advisory lock (the second is its id).
const PENDING_LOCK_NAMESPACE = 41;

type SendChangeKind = "QUANTITY_REDUCED" | "PRICE_LOWERED" | "NOT_SENT_SOLD_OUT" | "NOT_SENT_PRICE_RAISED";

// One entry of orders.send_changes: what sending changed on a line, for the confirmation screen.
interface SendChange {
  product_id: number;
  name: string;
  unit: string;
  kind: SendChangeKind;
  requested: number;
  sent: number;
  old_price: number;
  new_price: number;
}

interface SendLine {
  productId: number;
  quantity: number;
  unitPrice: number;
}

interface SendOrderInput {
  method: "PICKUP" | "DELIVERY";
  // Only for pickup: a local time today, within the store's pickup hours.
  pickupAt: string | null;
  // Only for delivery: STANDARD (as soon as possible) or SCHEDULED at deliveryTime (a local time
  // today, within the store's pickup hours).
  deliveryMode: DeliveryMode | null;
  deliveryTime: string | null;
  acceptPartial: boolean;
  lines: SendLine[];
}

export const PICKUP_TIME_PASSED = "Pickup time must be in the future.";
export const PICKUP_TIME_OUTSIDE = "Pickup must be today, within the store's pickup hours.";
export const DELIVERY_TIME_PASSED = "Delivery time must be in the future.";
export const DELIVERY_TIME_OUTSIDE = "Delivery must be today, within the store's pickup hours.";

export const PENDING_LIMIT_ERROR = `You have too many orders waiting for an answer (${MAX_PENDING_ORDERS}). Wait for the stores to respond or cancel one.`;

// Validates the body of POST /orders. Throws an HttpError with the first problem.
export const parseSendOrderBody = (body: Record<string, unknown>): SendOrderInput => {
  const { fulfilment_method, pickup_at, delivery_mode, delivery_time, accept_partial, items } = body;
  if (fulfilment_method !== undefined && fulfilment_method !== "PICKUP" && fulfilment_method !== "DELIVERY") {
    throw new HttpError(400, "Fulfilment method is not valid.");
  }
  const method = fulfilment_method === "DELIVERY" ? "DELIVERY" : "PICKUP";
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_ORDER_ITEMS) {
    throw new HttpError(400, `An order must have between 1 and ${MAX_ORDER_ITEMS} items.`);
  }
  if (accept_partial !== undefined && typeof accept_partial !== "boolean") {
    throw new HttpError(400, "Invalid request format.");
  }
  const lines: SendLine[] = [];
  for (const item of items as unknown[]) {
    const line = (item ?? {}) as Record<string, unknown>;
    const productId = parseId(line.product_id);
    if (productId === null) {
      throw new HttpError(404, "Product not found.");
    }
    const quantity = parseNumber(line.quantity);
    if (quantity === null || quantity <= 0) {
      throw new HttpError(400, "Quantity must be greater than zero.");
    }
    const unitPrice = parseNumber(line.unit_price);
    if (unitPrice === null || unitPrice < 0) {
      throw new HttpError(400, "Price is not valid.");
    }
    if (lines.some((existing) => existing.productId === productId)) {
      throw new HttpError(400, "A product can appear only once in an order.");
    }
    lines.push({ productId, quantity, unitPrice });
  }
  if (method === "PICKUP" && !isValidDateTime(pickup_at)) {
    throw new HttpError(400, "Pickup date is not valid.");
  }
  let deliveryMode: DeliveryMode | null = null;
  if (method === "DELIVERY") {
    if (delivery_mode !== undefined && delivery_mode !== "STANDARD" && delivery_mode !== "SCHEDULED") {
      throw new HttpError(400, "Delivery mode is not valid.");
    }
    deliveryMode = delivery_mode ?? "STANDARD";
    if (deliveryMode === "SCHEDULED" && !isValidDateTime(delivery_time)) {
      throw new HttpError(400, "Delivery time is not valid.");
    }
  }
  return {
    method,
    pickupAt: method === "PICKUP" ? (pickup_at as string) : null,
    deliveryMode,
    deliveryTime: deliveryMode === "SCHEDULED" ? (delivery_time as string) : null,
    acceptPartial: accept_partial ?? true,
    lines,
  };
};

interface LockedProduct {
  id: number;
  store_id: number;
  name: string;
  unit: string;
  discounted_price: string;
  sellable: boolean;
}

// Prices are compared in whole cents, so 3.5 and "3.50" are the same price.
const cents = (value: number) => Math.round(value * 100);

// A line the server would not send as it is (409 ORDER_NOT_SENT lists them).
interface ProblemLine {
  product_id: number;
  kind: SendChangeKind;
  requested: number;
  available: number;
  unit_price: number;
}

interface SentOrder {
  order: OrderRow;
  items: { id: number; product_id: number; quantity: string; unit_price: string }[];
  changes: SendChange[];
}

// Sends the order inside the caller's transaction. Lines with problems are handled by
// accept_partial: on, a line with less stock goes with what is left and a sold-out or more
// expensive line stays out; off, nothing is sent. Nothing sendable → 409 ORDER_NOT_SENT.
export const sendOrder = async (client: PoolClient, restaurantId: number, input: SendOrderInput): Promise<SentOrder> => {
  // Two parallel orders of one restaurant cannot both pass the limit.
  await client.query("SELECT pg_advisory_xact_lock($1, $2)", [PENDING_LOCK_NAMESPACE, restaurantId]);
  const pending = await client.query<{ count: string }>(
    "SELECT COUNT(*) AS count FROM orders WHERE orders.restaurant_id = $1 AND orders.status = 'Pending'",
    [restaurantId],
  );
  if (Number(pending.rows[0]!.count) >= MAX_PENDING_ORDERS) {
    throw new HttpError(409, PENDING_LIMIT_ERROR);
  }

  // Every product locked in ascending id, so orders sharing products cannot deadlock.
  const productIds = input.lines.map((line) => line.productId).sort((a, b) => a - b);
  const locked = await client.query<LockedProduct>(
    `SELECT products.id, products.store_id, products.name, products.unit, products.discounted_price,
            ${sellableProduct("products", "stores")} AS sellable
     FROM products
     JOIN users AS stores ON stores.id = products.store_id
     WHERE products.id = ANY($1::int[])
     ORDER BY products.id
     FOR UPDATE OF products`,
    [productIds],
  );
  if (locked.rows.length !== productIds.length) {
    throw new HttpError(404, "Product not found.");
  }
  const storeIds = new Set(locked.rows.map((product) => product.store_id));
  if (storeIds.size > 1) {
    throw new HttpError(400, "An order can contain products of one store only.");
  }
  const storeId = locked.rows[0]!.store_id;
  // A paused store takes no orders; the cart keeps everything until the pause ends.
  const store = await client.query<{ paused: boolean; pickup_schedule: Schedule | null }>(
    `SELECT ${ordersPaused("users")} AS paused, users.pickup_schedule FROM users WHERE users.id = $1`,
    [storeId],
  );
  if (store.rows[0]?.paused) {
    throw new HttpError(409, STORE_PAUSED_ERROR, { code: "STORE_PAUSED" });
  }
  // A pickup or a scheduled delivery is today, later than now, within the store's pickup hours
  // (a delivery may be at the closing time itself).
  const schedule = store.rows[0]?.pickup_schedule ?? null;
  if (input.method === "PICKUP") {
    const check = checkTodayTime(input.pickupAt, schedule, { closeIncluded: false });
    if (check === "past") throw new HttpError(400, PICKUP_TIME_PASSED);
    if (check !== "ok") throw new HttpError(400, PICKUP_TIME_OUTSIDE);
  } else if (input.deliveryMode === "SCHEDULED") {
    const check = checkTodayTime(input.deliveryTime, schedule, { closeIncluded: true });
    if (check === "past") throw new HttpError(400, DELIVERY_TIME_PASSED);
    if (check !== "ok") throw new HttpError(400, DELIVERY_TIME_OUTSIDE);
  }
  const products = new Map(locked.rows.map((product) => [product.id, product]));

  const changes: SendChange[] = [];
  const problems: ProblemLine[] = [];
  const sendable: { line: SendLine; product: LockedProduct; quantity: number; price: number }[] = [];
  for (const line of input.lines) {
    const product = products.get(line.productId)!;
    const price = parseFloat(product.discounted_price);
    const available = product.sellable ? await freeQuantity(client, product.id) : 0;
    const change = (kind: SendChangeKind, sent: number): SendChange => ({
      product_id: product.id,
      name: product.name,
      unit: product.unit,
      kind,
      requested: line.quantity,
      sent,
      old_price: line.unitPrice,
      new_price: price,
    });
    if (available <= 0) {
      problems.push({ product_id: product.id, kind: "NOT_SENT_SOLD_OUT", requested: line.quantity, available: 0, unit_price: price });
      changes.push(change("NOT_SENT_SOLD_OUT", 0));
      continue;
    }
    if (cents(price) > cents(line.unitPrice)) {
      problems.push({ product_id: product.id, kind: "NOT_SENT_PRICE_RAISED", requested: line.quantity, available, unit_price: price });
      changes.push(change("NOT_SENT_PRICE_RAISED", 0));
      continue;
    }
    const quantity = Math.min(line.quantity, available);
    if (quantity < line.quantity) {
      problems.push({ product_id: product.id, kind: "QUANTITY_REDUCED", requested: line.quantity, available, unit_price: price });
      changes.push(change("QUANTITY_REDUCED", quantity));
    }
    // A lower price is always applied.
    if (cents(price) < cents(line.unitPrice)) changes.push(change("PRICE_LOWERED", quantity));
    sendable.push({ line, product, quantity, price });
  }

  if (sendable.length === 0 || (!input.acceptPartial && problems.length > 0)) {
    throw new HttpError(409, "The order could not be sent.", { code: "ORDER_NOT_SENT", lines: problems });
  }

  // A delivery is quoted again for what is sent (the cart's estimate may be stale): its estimated
  // courier pickup becomes the order's pickup_at, as local time. A scheduled delivery arrives at
  // its time, so the courier's pickup is that time minus the quote's route.
  let pickupAt = input.pickupAt;
  let delivery: NewOrderDelivery | undefined;
  if (input.method === "DELIVERY") {
    const goods = sendable.reduce((sum, entry) => sum + cents(entry.quantity * entry.price), 0) / 100;
    const option = await quoteDelivery(client, storeId, restaurantId, goods);
    if (!option.available) {
      throw new HttpError(409, "Delivery is not available for this order.", {
        code: "DELIVERY_UNAVAILABLE",
        reason: option.reason,
      });
    }
    const { estimated_pickup_at, estimated_delivery_at } = option.estimate;
    let estimatedAt = estimated_delivery_at;
    let courierPickup = estimated_pickup_at;
    let deliveryTime: string | null = null;
    if (input.deliveryMode === "SCHEDULED") {
      // The local wall-clock time as an instant in the database's (the business) time zone.
      deliveryTime = (
        await client.query<{ at: Date }>("SELECT $1::timestamp::timestamptz AS at", [input.deliveryTime])
      ).rows[0]!.at.toISOString();
      const route = new Date(estimated_delivery_at).getTime() - new Date(estimated_pickup_at).getTime();
      estimatedAt = deliveryTime;
      courierPickup = new Date(new Date(deliveryTime).getTime() - route).toISOString();
    }
    const local = await client.query<{ local: string }>(
      `SELECT to_char($1::timestamptz, 'YYYY-MM-DD"T"HH24:MI:SS') AS local`,
      [courierPickup],
    );
    pickupAt = local.rows[0]!.local;
    delivery = {
      address: deliveryAddressText(option.dropoff),
      latitude: option.dropoff.latitude,
      longitude: option.dropoff.longitude,
      feeEstimate: option.estimate.price,
      estimatedAt,
      mode: input.deliveryMode ?? "STANDARD",
      deliveryTime,
    };
  }

  const order = await insertOrder(client, {
    storeId,
    restaurantId,
    pickupAt: pickupAt!,
    delivery,
    acceptPartial: input.acceptPartial,
    sendChanges: changes,
  });
  const items: SentOrder["items"] = [];
  for (const entry of sendable) {
    // unit_price keeps the agreed price, even if the store edits the product later.
    const inserted = await client.query<SentOrder["items"][number]>(
      `INSERT INTO order_items
         (order_id, product_id, restaurant_id, quantity, ordered_quantity, unit_price, status)
       VALUES ($1, $2, $3, $4, $4, $5, 'Pending')
       RETURNING order_items.id, order_items.product_id, order_items.quantity, order_items.unit_price`,
      [order.id, entry.product.id, restaurantId, entry.quantity, entry.price],
    );
    items.push(inserted.rows[0]!);
  }
  // The sent products leave the cart; lines not sent stay there with their flag (GET /cart).
  await client.query("DELETE FROM cart_items WHERE cart_items.restaurant_id = $1 AND cart_items.product_id = ANY($2::int[])", [
    restaurantId,
    sendable.map((entry) => entry.product.id),
  ]);
  await recordOrderCreated(client, order.id, { source: "RESTAURANT", actorId: restaurantId });
  await createNotification(client, {
    userId: storeId,
    type: "ORDER_CREATED",
    message: `New order ${formatOrderCode(order.code)}: ${items.length} ${items.length === 1 ? "item" : "items"}.`,
    orderId: order.id,
  });
  return { order, items, changes };
};
