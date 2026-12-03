import request from "supertest";
import app from "../src/app.js";
import pool from "../src/config/db.js";
import {
  cleanupUsers,
  createProduct,
  insertOrderItem,
  login,
  registerAndLogin,
  userId,
  type Agent,
} from "./helpers.js";

const STORE_A = "packing-store-a@test.com";
const STORE_B = "packing-store-b@test.com";
const RESTAURANT = "packing-restaurant@test.com";

let store: Agent;

// A one-item order with a chosen status and a pickup at `time` on CURRENT_DATE + `days`.
const insertItem = async (
  productId: number,
  { status = "Confirmed", days = 0, time = "10:00", quantity = 2 }: {
    status?: string;
    days?: number;
    time?: string;
    quantity?: number;
  } = {},
) => {
  const { orderId, itemId } = await insertOrderItem({
    productId,
    restaurantId: await userId(RESTAURANT),
    quantity,
    status,
    pickupAt: `(CURRENT_DATE + ${Number(days)}) + '${time}'::time`,
  });
  return { orderId, itemId };
};

// Turns an order into a delivery order whose goods are ready at local `time` on CURRENT_DATE + `days`.
const makeDelivery = async (orderId: number, { days = 0, time }: { days?: number; time: string }) => {
  await pool.query(
    `UPDATE orders SET fulfilment_method = 'DELIVERY', delivery_mode = 'STANDARD', delivery_address = 'Ferhadija 1',
       delivery_latitude = 43.859, delivery_longitude = 18.425, delivery_fee_estimate = 5,
       delivery_estimated_at = pickup_at,
       ready_at = ((CURRENT_DATE + ${Number(days)}) + $2::time) AT TIME ZONE current_setting('TimeZone')
     WHERE id = $1`,
    [orderId, time],
  );
};

const ids = (body: { orders: { id: number }[] }) => body.orders.map((order) => order.id);

describe("GET /api/orders/packing", () => {
  beforeEach(async () => {
    store = await registerAndLogin(STORE_A, "STORE");
    await registerAndLogin(RESTAURANT, "RESTAURANT");
  });

  afterEach(async () => {
    await cleanupUsers([STORE_A, STORE_B, RESTAURANT]);
  });

  it("lists today's accepted orders by ready time: a delivery's ready time, a pickup's pickup time", async () => {
    const product = await createProduct(store, { quantity: 50 });
    const late = await insertItem(product.id, { time: "23:59:59" });
    const early = await insertItem(product.id, { time: "00:00:01" });
    // A delivery ready at noon whose courier comes tomorrow is packed today.
    const delivery = await insertItem(product.id, { days: 1, time: "09:00" });
    await makeDelivery(delivery.orderId, { time: "12:00" });

    const response = await store.get("/api/orders/packing");
    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Packing list fetched successfully.");
    expect(ids(response.body)).toEqual([early.orderId, delivery.orderId, late.orderId]);
    expect(response.body.orders[1]).toMatchObject({ fulfilment_method: "DELIVERY" });
    expect(new Date(response.body.orders[1].ready_time).getTime()).toBe(
      new Date(response.body.orders[1].ready_at).getTime(),
    );
  });

  it("leaves out other days, orders not accepted or already handed over, and other stores' orders", async () => {
    const product = await createProduct(store, { quantity: 50 });
    await insertItem(product.id, { days: 1 });
    await insertItem(product.id, { days: -1 });
    await insertItem(product.id, { status: "Pending" });
    await insertItem(product.id, { status: "Rejected" });
    await insertItem(product.id, { status: "Cancelled" });
    await insertItem(product.id, { status: "Completed" });
    const inDelivery = await insertItem(product.id, { status: "InDelivery" });
    await makeDelivery(inDelivery.orderId, { time: "12:00" });
    // A delivery ready tomorrow is not today's, even with a courier pickup today.
    const tomorrow = await insertItem(product.id);
    await makeDelivery(tomorrow.orderId, { days: 1, time: "08:00" });
    const otherStore = await registerAndLogin(STORE_B, "STORE");
    const otherProduct = await createProduct(otherStore);
    await insertItem(otherProduct.id);

    const response = await store.get("/api/orders/packing");
    expect(response.body.orders).toEqual([]);
  });

  it("returns each order's items, rejected lines included, and whether it is marked ready", async () => {
    const milk = await createProduct(store, { name: "Mlijeko", quantity: 50 });
    const bread = await createProduct(store, { name: "Hljeb", quantity: 50 });
    const first = await insertItem(milk.id, { quantity: 3 });
    await insertItem(milk.id, { quantity: 4 });
    // A rejected bread line on the first order is not packed.
    await pool.query(
      `INSERT INTO order_items (order_id, product_id, restaurant_id, quantity, ordered_quantity, unit_price, status)
       VALUES ($1, $2, $3, 5, 5, 5, 'Rejected')`,
      [first.orderId, bread.id, await userId(RESTAURANT)],
    );
    await insertItem(bread.id, { quantity: 1 });

    await store.post(`/api/orders/${first.orderId}/prepared`);

    const response = await store.get("/api/orders/packing");
    expect(response.body.orders).toHaveLength(3);
    expect(response.body.products).toBeUndefined();
    expect(response.body.orders.map((row: { prepared_at: string | null }) => row.prepared_at !== null)).toEqual([true, false, false]);
    expect(response.body.orders.every((row: { in_preparation: boolean }) => row.in_preparation)).toBe(true);
    // The order still lists the rejected line, marked as such, for the store's own check.
    const order = response.body.orders.find((row: { id: number }) => row.id === first.orderId);
    expect(order.items.map((item: { status: string }) => item.status)).toEqual(["Confirmed", "Rejected"]);
  });

  it("is only for stores", async () => {
    const restaurant = await login(RESTAURANT);
    expect((await restaurant.get("/api/orders/packing")).status).toBe(403);
    expect((await request(app).get("/api/orders/packing")).status).toBe(401);
  });
});

describe("POST and DELETE /api/orders/:id/prepared", () => {
  let restaurant: Agent;

  beforeEach(async () => {
    store = await registerAndLogin(STORE_A, "STORE");
    restaurant = await registerAndLogin(RESTAURANT, "RESTAURANT");
  });

  afterEach(async () => {
    await cleanupUsers([STORE_A, STORE_B, RESTAURANT]);
  });

  const row = async (orderId: number) =>
    (await pool.query("SELECT prepared_at, prepared_by, status FROM orders WHERE id = $1", [orderId])).rows[0];
  const history = async (agent: Agent, orderId: number) =>
    ((await agent.get(`/api/orders/${orderId}`)).body.order.history as { to_status: string; source: string }[]).map(
      (entry) => `${entry.to_status}:${entry.source}`,
    );

  it("marks the store's order ready once, moves it back, and records both for the store only", async () => {
    const product = await createProduct(store, { quantity: 10 });
    const { orderId } = await insertItem(product.id);

    const prepared = await store.post(`/api/orders/${orderId}/prepared`);
    expect(prepared.status).toBe(200);
    expect(prepared.body.message).toBe("Order marked as ready.");
    const first = await row(orderId);
    expect(first.prepared_at).not.toBeNull();
    expect(first.prepared_by).toBe(await userId(STORE_A));
    expect(first.status).toBe("Confirmed");

    // Idempotent: the first time stays and no second history row is written.
    expect((await store.post(`/api/orders/${orderId}/prepared`)).status).toBe(200);
    expect((await row(orderId)).prepared_at).toEqual(first.prepared_at);
    expect((await store.get(`/api/orders/${orderId}`)).body.order.prepared_at).not.toBeNull();

    const unprepared = await store.delete(`/api/orders/${orderId}/prepared`);
    expect(unprepared.status).toBe(200);
    expect(unprepared.body.message).toBe("Order moved back to preparation.");
    expect(await row(orderId)).toMatchObject({ prepared_at: null, prepared_by: null });
    expect((await store.delete(`/api/orders/${orderId}/prepared`)).status).toBe(200);

    expect((await history(store, orderId)).slice(-2)).toEqual(["Prepared:STORE", "Unprepared:STORE"]);
    expect(await history(restaurant, orderId)).not.toEqual(expect.arrayContaining(["Prepared:STORE"]));
  });

  it("refuses another store's order, a restaurant, and a missing order", async () => {
    const product = await createProduct(store);
    const { orderId } = await insertItem(product.id);
    const otherStore = await registerAndLogin(STORE_B, "STORE");
    const foreign = await otherStore.post(`/api/orders/${orderId}/prepared`);
    expect(foreign.status).toBe(404);
    expect(foreign.body.error).toBe("Order not found.");
    expect((await otherStore.delete(`/api/orders/${orderId}/prepared`)).status).toBe(404);
    expect((await restaurant.post(`/api/orders/${orderId}/prepared`)).status).toBe(403);
    expect((await store.post("/api/orders/999999/prepared")).status).toBe(404);
    expect((await row(orderId)).prepared_at).toBeNull();
  });

  it.each(["Pending", "Completed", "Rejected", "Cancelled", "InDelivery"])("refuses a %s order", async (status) => {
    const product = await createProduct(store);
    const { orderId } = await insertItem(product.id, { status });
    const response = await store.post(`/api/orders/${orderId}/prepared`);
    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Only accepted orders can be marked as ready.");
    const back = await store.delete(`/api/orders/${orderId}/prepared`);
    expect(back.status).toBe(400);
    expect(back.body.error).toBe("Only accepted orders can be moved back to preparation.");
  });

  it("refuses a later day's order until its day, and keeps a handed-over order ready", async () => {
    const product = await createProduct(store, { quantity: 10 });
    const later = await insertItem(product.id, { days: 1 });
    const early = await store.post(`/api/orders/${later.orderId}/prepared`);
    expect(early.status).toBe(400);
    expect(early.body.error).toBe("An order for a later day cannot be marked as ready yet.");

    const today = await insertItem(product.id);
    await store.post(`/api/orders/${today.orderId}/prepared`);
    expect((await store.post(`/api/orders/${today.orderId}/complete`)).status).toBe(200);
    expect((await store.delete(`/api/orders/${today.orderId}/prepared`)).status).toBe(400);
    expect((await row(today.orderId)).prepared_at).not.toBeNull();
  });

  it("refuses the handover of a pickup that is not marked ready", async () => {
    const product = await createProduct(store);
    const { orderId } = await insertItem(product.id);
    const refused = await store.post(`/api/orders/${orderId}/complete`);
    expect(refused.status).toBe(400);
    expect(refused.body.error).toBe("Mark the order as ready first.");
    expect((await row(orderId)).status).toBe("Confirmed");

    await store.post(`/api/orders/${orderId}/prepared`);
    expect((await store.post(`/api/orders/${orderId}/complete`)).status).toBe(200);
    expect((await row(orderId)).status).toBe("Completed");
  });
});
