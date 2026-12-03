import pool from "../src/config/db.js";
import { cancelMissedPickups } from "../src/jobs/cancelMissedPickups.js";
import {
  cleanupUsers,
  createProduct,
  insertOrderItem,
  registerAndLogin,
  userId,
  type Agent,
  handOverOrder,
} from "./helpers.js";

const STORE = "missed-store@test.com";
const RESTAURANT = "missed-restaurant@test.com";

let store: Agent;

// A Confirmed (or `status`) one-item pickup order at the SQL timestamp `pickupAt`.
const insertPickup = async (productId: number, pickupAt: string, { status = "Confirmed", quantity = 2 } = {}) =>
  insertOrderItem({ productId, restaurantId: await userId(RESTAURANT), quantity, status, pickupAt });

const orderStatus = async (orderId: number) =>
  (await pool.query<{ status: string }>("SELECT status FROM orders WHERE id = $1", [orderId])).rows[0]!.status;

const itemStatus = async (itemId: number) =>
  (await pool.query<{ status: string }>("SELECT status FROM order_items WHERE id = $1", [itemId])).rows[0]!.status;

const productRow = async (id: number) =>
  (await pool.query<{ status: string }>("SELECT status FROM products WHERE id = $1", [id])).rows[0]!;

const notifications = async (email: string) =>
  (
    await pool.query<{ type: string; order_id: number; message: string }>(
      "SELECT type, order_id, message FROM notifications WHERE user_id = $1 ORDER BY id",
      [await userId(email)],
    )
  ).rows;

// Wall-clock instants in Europe/Sarajevo, given in UTC (CET = UTC+1, CEST = UTC+2).
const at = (iso: string) => new Date(iso);

describe("cancelling missed pickups (jobs/cancelMissedPickups.ts)", () => {
  beforeEach(async () => {
    store = await registerAndLogin(STORE, "STORE");
    await registerAndLogin(RESTAURANT, "RESTAURANT");
  });

  afterEach(async () => {
    await cleanupUsers([STORE, RESTAURANT]);
  });

  it("cancels a pickup from an earlier day: items, stock, history and both sides notified", async () => {
    const product = await createProduct(store, { quantity: 4 });
    const { orderId, itemId } = await insertPickup(product.id, "CURRENT_DATE - 1 + time '10:00'", { quantity: 4 });
    await pool.query("UPDATE products SET status = 'Sold' WHERE id = $1", [product.id]);

    expect(await cancelMissedPickups()).toBe(1);

    expect(await orderStatus(orderId)).toBe("Cancelled");
    expect(await itemStatus(itemId)).toBe("Cancelled");
    // The quantity is back on offer: the sold-out product is available again.
    expect((await productRow(product.id)).status).toBe("Available");
    const history = await pool.query(
      `SELECT from_status, to_status, source, reason FROM order_status_history
       WHERE order_id = $1 AND item_id IS NULL ORDER BY id DESC LIMIT 1`,
      [orderId],
    );
    expect(history.rows[0]).toEqual({
      from_status: "Confirmed",
      to_status: "Cancelled",
      source: "SYSTEM",
      reason: "Not picked up by the end of the pickup day.",
    });
    expect(await notifications(RESTAURANT)).toEqual([
      expect.objectContaining({ type: "ORDER_PICKUP_MISSED", order_id: orderId }),
    ]);
    expect(await notifications(STORE)).toEqual([
      expect.objectContaining({
        type: "ORDER_AUTO_CANCELLED_NOT_PICKED_UP",
        order_id: orderId,
        message: expect.stringContaining("was cancelled automatically because it was not picked up"),
      }),
    ]);

    // The store's order page shows who cancelled it and why.
    const details = await store.get(`/api/orders/${orderId}`);
    expect(details.body.order.steps).toMatchObject({ cancelled_by: "SYSTEM" });
    expect(details.body.order.history.at(-1)).toMatchObject({
      to_status: "Cancelled",
      source: "SYSTEM",
      reason: "Not picked up by the end of the pickup day.",
    });
  });

  it("is idempotent: a second run cancels nothing and sends nothing", async () => {
    const product = await createProduct(store, { quantity: 4 });
    await insertPickup(product.id, "CURRENT_DATE - 2 + time '18:00'");
    expect(await cancelMissedPickups()).toBe(1);
    expect(await cancelMissedPickups()).toBe(0);
    expect(await notifications(STORE)).toHaveLength(1);
    expect(await notifications(RESTAURANT)).toHaveLength(1);
  });

  it("leaves an expired product expired", async () => {
    const product = await createProduct(store, { quantity: 4 });
    const { orderId } = await insertPickup(product.id, "CURRENT_DATE - 2 + time '10:00'", { quantity: 4 });
    await pool.query("UPDATE products SET status = 'Sold', expiry_date = CURRENT_DATE - 1 WHERE id = $1", [product.id]);

    expect(await cancelMissedPickups()).toBe(1);
    expect(await orderStatus(orderId)).toBe("Cancelled");
    expect((await productRow(product.id)).status).toBe("Sold");
  });

  it("does not cancel a pickup today, even after its pickup time, nor a later one", async () => {
    const product = await createProduct(store, { quantity: 10 });
    const passed = await insertPickup(product.id, "CURRENT_DATE + time '00:00:01'");
    const later = await insertPickup(product.id, "CURRENT_DATE + 1 + time '10:00'");

    expect(await cancelMissedPickups()).toBe(0);
    expect(await orderStatus(passed.orderId)).toBe("Confirmed");
    expect(await orderStatus(later.orderId)).toBe("Confirmed");
    // The store can still hand it over today.
    expect((await handOverOrder(store, passed.orderId)).status).toBe(200);
  });

  it.each(["Pending", "Completed", "Cancelled", "Rejected"])("leaves a %s order from an earlier day alone", async (status) => {
    const product = await createProduct(store, { quantity: 4 });
    const { orderId } = await insertPickup(product.id, "CURRENT_DATE - 1 + time '10:00'", { status });
    expect(await cancelMissedPickups()).toBe(0);
    expect(await orderStatus(orderId)).toBe(status);
    expect(await notifications(STORE)).toEqual([]);
  });

  it("leaves an accepted delivery order alone (never late)", async () => {
    const product = await createProduct(store, { quantity: 4 });
    const { orderId } = await insertPickup(product.id, "CURRENT_DATE - 2 + time '10:00'");
    await pool.query(
      `UPDATE orders SET fulfilment_method = 'DELIVERY', delivery_address = 'Ulica 1', delivery_latitude = 43.85,
         delivery_longitude = 18.41, delivery_fee_estimate = 5, delivery_estimated_at = NOW(), delivery_mode = 'STANDARD'
       WHERE id = $1`,
      [orderId],
    );
    expect(await cancelMissedPickups()).toBe(0);
    expect(await orderStatus(orderId)).toBe("Confirmed");
  });

  it("includes an order the restaurant switched to pickup after a failed delivery", async () => {
    const product = await createProduct(store, { quantity: 4 });
    const { orderId } = await insertPickup(product.id, "CURRENT_DATE - 1 + time '12:00'");
    await pool.query("UPDATE orders SET switched_to_pickup_at = NOW() - INTERVAL '1 day' WHERE id = $1", [orderId]);
    expect(await cancelMissedPickups()).toBe(1);
    expect(await orderStatus(orderId)).toBe("Cancelled");
  });

  // The day ends at 00:00 Europe/Sarajevo, not in UTC or London.
  it.each([
    ["an ordinary night", "2027-01-14 20:00", "2027-01-14T22:59:59Z", "2027-01-14T23:00:00Z"],
    // Clocks go forward at 02:00 on Mar 28, 2027: the night before still ends at 00:00 CET.
    ["the night before summer time", "2027-03-27 20:00", "2027-03-27T22:59:59Z", "2027-03-27T23:00:00Z"],
    // The first night of summer time ends at 00:00 CEST (UTC+2).
    ["the night after summer time starts", "2027-03-28 10:00", "2027-03-28T21:59:59Z", "2027-03-28T22:00:00Z"],
    // Clocks go back at 03:00 on Oct 31, 2027: the night before ends at 00:00 CEST.
    ["the night before winter time", "2027-10-30 20:00", "2027-10-30T21:59:59Z", "2027-10-30T22:00:00Z"],
    // The first night of winter time ends at 00:00 CET (UTC+1).
    ["the night after winter time starts", "2027-10-31 10:00", "2027-10-31T22:59:59Z", "2027-10-31T23:00:00Z"],
  ])("cancels at local midnight on %s", async (_label, pickupAt, before, midnight) => {
    const product = await createProduct(store, { quantity: 4 });
    const { orderId } = await insertPickup(product.id, `'${pickupAt}'::timestamp`);

    expect(await cancelMissedPickups(at(before))).toBe(0);
    expect(await orderStatus(orderId)).toBe("Confirmed");
    expect(await cancelMissedPickups(at(midnight))).toBe(1);
    expect(await orderStatus(orderId)).toBe("Cancelled");
  });
});
