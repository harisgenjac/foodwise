import type { Notification } from "pg";
import pool from "../src/config/db.js";
import { getDeliveryProvider, loadDeliveryConfig } from "../src/delivery/config.js";
import { MockProvider } from "../src/delivery/mock.js";
import { receiveDeliveryWebhook } from "../src/services/deliveryEvents.js";
import { advanceDemoDeliveries, demoCourierEnabled } from "../src/jobs/demoCourier.js";
import { type Agent, cityId, cleanupUsers, createProduct, registerAndLogin, userId } from "./helpers.js";

// The demo courier (jobs/demoCourier.ts): on the demo site (DEMO_MODE=true, the mock made with
// `demo`) every delivery plays out on its own through the signed webhook path. The time is a fake
// clock given to the job and to a demo mock; every step uses a new mock, as after a restart, so the
// next step can only come from the database.
const STORE = "demo-courier-store@test.com";
const RESTAURANT = "demo-courier-restaurant@test.com";
const MINUTE = 60_000;

let store: Agent;
let restaurant: Agent;
let storeId: number;
let restaurantId: number;

// A demo mock whose clock is `at` (a fresh one each time: the mock forgot everything).
const demoMock = (at: Date) =>
  new MockProvider({ webhookSecret: loadDeliveryConfig().webhookSecret, demo: true, now: () => at });

const runAt = (at: Date) => advanceDemoDeliveries(demoMock(at), at);

beforeEach(async () => {
  vi.stubEnv("DEMO_MODE", "true");
  store = await registerAndLogin(STORE, "STORE");
  restaurant = await registerAndLogin(RESTAURANT, "RESTAURANT");
  storeId = await userId(STORE);
  restaurantId = await userId(RESTAURANT);
  const sarajevo = await cityId("Sarajevo");
  // Sarajevo centre → Ilidža, inside the mock's zone (as in tests/deliveryWebhooks.test.ts).
  await pool.query(
    "UPDATE users SET city_id = $2, address = 'Ferhadija 1', phone = '033000000', latitude = 43.8563, longitude = 18.4131 WHERE id = $1",
    [storeId, sarajevo],
  );
  await pool.query(
    "UPDATE users SET city_id = $2, address = 'Butmirska cesta 2', phone = '033111111', latitude = 43.8296, longitude = 18.3103 WHERE id = $1",
    [restaurantId, sarajevo],
  );
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await cleanupUsers([STORE, RESTAURANT]);
});

// A delivery order accepted with the goods ready in 10 minutes: the mock created its delivery.
const acceptedDelivery = async () => {
  const product = await createProduct(store, { quantity: 10, discounted_price: 5 });
  await restaurant.put(`/api/cart/items/${product.id}`).send({ quantity: 2 });
  const sent = await restaurant.post("/api/orders").send({
    fulfilment_method: "DELIVERY",
    items: [{ product_id: product.id, quantity: 2, unit_price: 5 }],
  });
  expect(sent.status).toBe(201);
  const orderId = sent.body.order.id as number;
  const accepted = await store.post(`/api/orders/${orderId}/decision`).send({
    items: [{ item_id: sent.body.order.items[0].id, action: "ACCEPT" }],
    ready_at: new Date(Date.now() + 10 * MINUTE).toISOString(),
  });
  expect(accepted.status).toBe(200);
  return orderId;
};

const deliveryOf = async (orderId: number) =>
  (
    await pool.query<{
      status: string;
      created_at: Date;
      courier_name: string | null;
      courier_assigned_at: Date | null;
      picked_up_at: Date | null;
      estimated_pickup_at: Date;
      estimated_delivery_at: Date;
      tracking_url: string | null;
    }>(
      `SELECT deliveries.status, deliveries.created_at, deliveries.courier_name, deliveries.courier_assigned_at,
              deliveries.picked_up_at, deliveries.estimated_pickup_at, deliveries.estimated_delivery_at,
              deliveries.tracking_url
       FROM deliveries WHERE deliveries.order_id = $1`,
      [orderId],
    )
  ).rows[0]!;

const orderStatus = async (orderId: number) =>
  (await pool.query<{ status: string }>("SELECT orders.status FROM orders WHERE orders.id = $1", [orderId])).rows[0]!.status;

const historyStatuses = async (orderId: number) =>
  (
    await pool.query<{ to_status: string }>(
      "SELECT order_status_history.to_status FROM order_status_history WHERE order_status_history.order_id = $1 ORDER BY order_status_history.id",
      [orderId],
    )
  ).rows.map((row) => row.to_status);

const later = (from: Date, minutes: number, seconds = 0) => new Date(from.getTime() + minutes * MINUTE + seconds * 1000);

describe("demoCourierEnabled", () => {
  it("is on only with DEMO_MODE=true and a mock made for the demo", () => {
    const demo = demoMock(new Date());
    expect(demoCourierEnabled(demo)).toBe(true);
    expect(demoCourierEnabled(new MockProvider({ webhookSecret: "x".repeat(16) }))).toBe(false);
    vi.stubEnv("DEMO_MODE", "false");
    expect(demoCourierEnabled(demo)).toBe(false);
  });

  it("the provider is made for the demo only in demo mode", async () => {
    const { createDeliveryProvider } = await import("../src/delivery/config.js");
    const config = loadDeliveryConfig();
    expect((createDeliveryProvider(config) as MockProvider).demo).toBe(true);
    vi.stubEnv("DEMO_MODE", "");
    expect((createDeliveryProvider(config) as MockProvider).demo).toBe(false);
  });
});

describe("advanceDemoDeliveries", () => {
  it("does nothing without demo mode", async () => {
    const orderId = await acceptedDelivery();
    vi.stubEnv("DEMO_MODE", "false");
    expect(await runAt(later(new Date(), 60))).toBe(0);
    expect((await deliveryOf(orderId)).status).toBe("CREATED");
  });

  it("plays the delivery through when the store marks the order ready", async () => {
    const orderId = await acceptedDelivery();
    const created = (await deliveryOf(orderId)).created_at;

    // Not before a minute after the delivery was created.
    expect(await runAt(later(created, 0, 50))).toBe(0);
    expect((await deliveryOf(orderId)).status).toBe("CREATED");

    const assignedAt = later(created, 1, 5);
    expect(await runAt(assignedAt)).toBe(1);
    const assigned = await deliveryOf(orderId);
    expect(assigned.status).toBe("COURIER_ASSIGNED");
    expect(assigned.courier_name).not.toBeNull();
    expect(assigned.courier_assigned_at!.getTime()).toBe(assignedAt.getTime());
    // The tracking page is the order's own page (the dev page is not in a production build).
    expect(assigned.tracking_url).toMatch(new RegExp(`/orders/${orderId}$`));
    // The expected pickup (shown on both order pages) is kept: the goods are ready in 10 minutes.
    expect(assigned.estimated_pickup_at.getTime()).toBeGreaterThan(later(assignedAt, 5).getTime());
    const page = await restaurant.get(`/api/orders/${orderId}`);
    expect(new Date(page.body.order.delivery.estimated_pickup_at).getTime()).toBe(assigned.estimated_pickup_at.getTime());

    // The store marks the order ready: the courier comes a minute later, but not sooner than 2
    // minutes after the assignment.
    expect((await store.post(`/api/orders/${orderId}/prepared`)).status).toBe(200);
    expect(await runAt(later(assignedAt, 1, 50))).toBe(0);
    const pickedUpAt = later(assignedAt, 2, 5);
    expect(await runAt(pickedUpAt)).toBe(1);
    const pickedUp = await deliveryOf(orderId);
    expect(pickedUp.status).toBe("PICKED_UP");
    expect(await orderStatus(orderId)).toBe("InDelivery");
    // The arrival is the demo route: 3 minutes after the pickup.
    expect(pickedUp.estimated_delivery_at.getTime()).toBe(later(pickedUpAt, 3).getTime());

    expect(await runAt(later(pickedUpAt, 2, 50))).toBe(0);
    expect(await runAt(later(pickedUpAt, 3, 5))).toBe(1);
    expect((await deliveryOf(orderId)).status).toBe("DELIVERED");
    expect(await orderStatus(orderId)).toBe("Completed");
    expect(await historyStatuses(orderId)).not.toContain("TakenUnprepared");

    // Through the webhook path: every step is a stored, applied event, and both sides are told.
    const events = await pool.query<{ type: string; applied: boolean }>(
      `SELECT delivery_events.type, delivery_events.applied FROM delivery_events
       JOIN deliveries ON deliveries.id = delivery_events.delivery_id
       WHERE deliveries.order_id = $1 ORDER BY delivery_events.id`,
      [orderId],
    );
    expect(events.rows).toEqual([
      { type: "delivery.courier_assigned", applied: true },
      { type: "delivery.picked_up", applied: true },
      { type: "delivery.delivered", applied: true },
    ]);
    const delivered = await pool.query<{ user_id: number }>(
      "SELECT notifications.user_id FROM notifications WHERE notifications.order_id = $1 AND notifications.type = 'DELIVERY_DELIVERED'",
      [orderId],
    );
    expect(delivered.rows.map((row) => row.user_id).sort()).toEqual([storeId, restaurantId].sort());
  });

  it("without the ready mark the courier comes at the expected pickup and takes the goods unprepared", async () => {
    const orderId = await acceptedDelivery();
    const created = (await deliveryOf(orderId)).created_at;
    expect(await runAt(later(created, 1, 5))).toBe(1);
    const expectedPickup = (await deliveryOf(orderId)).estimated_pickup_at;

    expect(await runAt(new Date(expectedPickup.getTime() - 10_000))).toBe(0);
    expect((await deliveryOf(orderId)).status).toBe("COURIER_ASSIGNED");
    expect(await runAt(new Date(expectedPickup.getTime() + 5_000))).toBe(1);
    expect((await deliveryOf(orderId)).status).toBe("PICKED_UP");
    expect(await historyStatuses(orderId)).toContain("TakenUnprepared");
  });

  it("catches up after a quiet time one step per run, with the courier's own minutes from then on", async () => {
    const orderId = await acceptedDelivery();
    const muchLater = later(new Date(), 90);
    expect(await runAt(muchLater)).toBe(1);
    expect((await deliveryOf(orderId)).status).toBe("COURIER_ASSIGNED");
    // Assigned just now: the courier needs 2 minutes to the store (the expected pickup has passed).
    expect(await runAt(later(muchLater, 0, 30))).toBe(0);
    expect(await runAt(later(muchLater, 2, 5))).toBe(1);
    expect((await deliveryOf(orderId)).status).toBe("PICKED_UP");
    expect(await runAt(later(muchLater, 4))).toBe(0);
    expect(await runAt(later(muchLater, 5, 10))).toBe(1);
    expect(await orderStatus(orderId)).toBe("Completed");
  });

  it("leaves a failed delivery alone", async () => {
    const orderId = await acceptedDelivery();
    const mock = getDeliveryProvider() as MockProvider;
    const { provider_delivery_id } = (
      await pool.query<{ provider_delivery_id: string }>(
        "SELECT deliveries.provider_delivery_id FROM deliveries WHERE deliveries.order_id = $1",
        [orderId],
      )
    ).rows[0]!;
    const failed = mock.simulate(provider_delivery_id, "delivery.failed");
    expect(await receiveDeliveryWebhook(mock, failed.rawBody, failed.headers)).toBe("APPLIED");

    expect(await runAt(later(new Date(), 60))).toBe(0);
    expect((await deliveryOf(orderId)).status).toBe("FAILED");
  });

  it("each step sends the live event to both parties of the order", async () => {
    const orderId = await acceptedDelivery();
    const created = (await deliveryOf(orderId)).created_at;
    const client = await pool.connect();
    const received: Record<string, unknown>[] = [];
    const onNotification = (message: Notification) => {
      if (message.payload) received.push(JSON.parse(message.payload) as Record<string, unknown>);
    };
    client.on("notification", onNotification);
    try {
      await client.query("LISTEN live_events");
      expect(await runAt(later(created, 1, 5))).toBe(1);
      await vi.waitFor(() =>
        expect(received).toContainEqual({ kind: "order", order_id: orderId, user_ids: [storeId, restaurantId] }),
      );
    } finally {
      client.off("notification", onNotification);
      await client.query("UNLISTEN live_events");
      client.release();
    }
  });
});
