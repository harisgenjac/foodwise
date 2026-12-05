import pool from "../src/config/db.js";
import {
  cleanupUsers,
  createProduct,
  futureDate,
  registerAndLogin,
  orderOne,
  userId,
  type Agent,
  insertOrderItem,
  acceptItem,
  itemOrderAction,
  orderOf,
  laterToday,
  handOverItem,
} from "./helpers.js";

const STORE_A = "pickups-store-a@test.com";
const STORE_B = "pickups-store-b@test.com";
const RESTAURANT_A = "pickups-restaurant-a@test.com";

let store: Agent;
let restaurant: Agent;

// Inserts a one-item order with a chosen status and a pickup at `time` on CURRENT_DATE + `days`
// (the API only accepts future pickups and always starts as Pending).
const insertItem = async (
  productId: number,
  restaurantEmail: string,
  { status = "Confirmed", days = 0, time = "10:00", quantity = 2 }: {
    status?: string;
    days?: number;
    time?: string;
    quantity?: number;
  } = {},
) => {
  const { itemId } = await insertOrderItem({
    productId,
    restaurantId: await userId(restaurantEmail),
    quantity,
    status,
    pickupAt: `(CURRENT_DATE + ${Number(days)}) + '${time}'::time`,
  });
  return itemId;
};

// The order of an item: the pickups list shows orders.
const orderIdOf = orderOf;

const itemRow = async (id: number) =>
  (
    await pool.query<{ status: string; picked_up_at: Date | null }>(
      "SELECT status, picked_up_at FROM order_items WHERE id = $1",
      [id],
    )
  ).rows[0]!;

const availableQuantity = async (productId: number) => {
  const response = await store.get(`/api/products/${productId}`);
  return parseFloat(response.body.product.available_quantity);
};

const notificationTypes = async (email: string) =>
  (
    await pool.query<{ type: string }>("SELECT type FROM notifications WHERE user_id = $1", [await userId(email)])
  ).rows.map((row) => row.type);

const ids = (body: { orders: { id: number }[] }) => body.orders.map((r) => r.id);

describe("Pickups", () => {
  beforeEach(async () => {
    store = await registerAndLogin(STORE_A, "STORE");
    restaurant = await registerAndLogin(RESTAURANT_A, "RESTAURANT");
  });

  afterEach(async () => {
    await cleanupUsers([STORE_A, STORE_B, RESTAURANT_A]);
  });

  describe("GET /api/orders/pickups", () => {
    it("splits Confirmed orders into today and upcoming, and lists Completed", async () => {
      const product = await createProduct(store, { quantity: 20 });
      const earlier = await insertItem(product.id, RESTAURANT_A, { days: 0, time: "00:00:01" });
      const later = await insertItem(product.id, RESTAURANT_A, { days: 0, time: "23:59:59" });
      const upcoming = await insertItem(product.id, RESTAURANT_A, { days: 2 });
      const completed = await insertItem(product.id, RESTAURANT_A, { status: "Completed", days: -1 });
      await insertItem(product.id, RESTAURANT_A, { status: "Pending", days: 0 });
      // An earlier day's accepted order still open (a delivery whose courier never came) is not Today.
      await insertItem(product.id, RESTAURANT_A, { days: -1 });

      const today = await store.get("/api/orders/pickups?scope=today");
      expect(today.status).toBe(200);
      // A pickup time that passed earlier today stays on Today (a missed pickup is cancelled at midnight).
      expect(ids(today.body)).toEqual([await orderIdOf(earlier), await orderIdOf(later)]);
      expect(today.body.orders[0]).not.toHaveProperty("is_overdue");
      expect(today.body.orders[0]).not.toHaveProperty("days_overdue");

      const next = await store.get("/api/orders/pickups?scope=upcoming");
      expect(ids(next.body)).toEqual([await orderIdOf(upcoming)]);

      const done = await store.get("/api/orders/pickups?scope=completed");
      expect(ids(done.body)).toEqual([await orderIdOf(completed)]);
      expect(done.body.orders[0].picked_up_at).not.toBeNull();
    });

    it("returns the restaurant on the other side of the handover", async () => {
      await pool.query("UPDATE users SET business_name = 'Bistro A', phone = '061111111' WHERE email = $1", [RESTAURANT_A]);
      const product = await createProduct(store);
      await insertItem(product.id, RESTAURANT_A);

      const storeView = await store.get("/api/orders/pickups?scope=today");
      expect(storeView.body.orders[0]).toMatchObject({ business_name: "Bistro A", party_phone: "061111111" });
    });

    it("shows only the store's own pickups", async () => {
      const otherStore = await registerAndLogin(STORE_B, "STORE");
      const product = await createProduct(store);
      await insertItem(product.id, RESTAURANT_A);

      expect((await otherStore.get("/api/orders/pickups?scope=today")).body.orders).toEqual([]);
      expect((await store.get("/api/orders/pickups?scope=today")).body.orders).toHaveLength(1);
    });

    it("is the store's page: a restaurant gets 403", async () => {
      const response = await restaurant.get("/api/orders/pickups?scope=today");
      expect(response.status).toBe(403);
      expect(response.body.error).toBe("You do not have the required role for this action.");
    });

    it("filters by product name", async () => {
      const milk = await createProduct(store, { name: "Mlijeko" });
      const bread = await createProduct(store, { name: "Hljeb" });
      const milkItem = await insertItem(milk.id, RESTAURANT_A);
      await insertItem(bread.id, RESTAURANT_A);

      const response = await store.get("/api/orders/pickups?scope=today&name=mlij");
      expect(ids(response.body)).toEqual([await orderIdOf(milkItem)]);
    });

    it("searches the handed-over orders by code, restaurant or product and filters them by day", async () => {
      await pool.query("UPDATE users SET business_name = 'Bistro Avlija' WHERE email = $1", [RESTAURANT_A]);
      const milk = await createProduct(store, { name: "Mlijeko", quantity: 10 });
      const bread = await createProduct(store, { name: "Hljeb", quantity: 10 });
      const milkOrder = await orderIdOf(await insertItem(milk.id, RESTAURANT_A, { status: "Completed" }));
      const breadOrder = await orderIdOf(await insertItem(bread.id, RESTAURANT_A, { status: "Completed", days: -1 }));
      // Handed over today at 10:00 and yesterday at 23:30, local time (the session time zone).
      await pool.query("UPDATE orders SET picked_up_at = CURRENT_DATE + '10:00'::time WHERE id = $1", [milkOrder]);
      await pool.query("UPDATE orders SET picked_up_at = CURRENT_DATE - 1 + '23:30'::time WHERE id = $1", [breadOrder]);
      const { rows } = await pool.query<{ code: string }>("SELECT code FROM orders WHERE id = $1", [breadOrder]);
      const breadCode = rows[0]!.code;
      const { rows: days } = await pool.query<{ today: string; yesterday: string }>(
        "SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today, to_char(CURRENT_DATE - 1, 'YYYY-MM-DD') AS yesterday",
      );

      const search = async (params: string) => ids((await store.get(`/api/orders/pickups?scope=completed&${params}`)).body);
      expect(await search("q=mlij")).toEqual([milkOrder]);
      expect(await search("q=avlija")).toEqual([milkOrder, breadOrder]);
      expect(await search(`q=${encodeURIComponent(`#${breadCode.slice(0, 2).toLowerCase()}`)}`)).toContain(breadOrder);
      expect(await search(`date=${days[0]!.today}`)).toEqual([milkOrder]);
      expect(await search(`date=${days[0]!.yesterday}`)).toEqual([breadOrder]);
      expect(await search(`date=${days[0]!.today}&q=hljeb`)).toEqual([]);

      const invalid = await store.get("/api/orders/pickups?scope=completed&date=2026-02-30");
      expect(invalid.status).toBe(400);
      expect(invalid.body.error).toBe("Invalid filter.");
    });

    it.each(["", "scope=all"])("returns 400 for an invalid scope (%s)", async (query) => {
      const response = await store.get(`/api/orders/pickups?${query}`);
      expect(response.status).toBe(400);
      expect(response.body.error).toBe("Invalid filter.");
    });
  });

  describe("GET /api/orders/pickups/counts", () => {
    it("counts today, upcoming and completed pickups", async () => {
      const product = await createProduct(store, { quantity: 20 });
      await insertItem(product.id, RESTAURANT_A, { days: 0, time: "00:00:01" });
      await insertItem(product.id, RESTAURANT_A, { days: 3 });
      await insertItem(product.id, RESTAURANT_A, { status: "Completed", days: -1 });

      const storeCounts = await store.get("/api/orders/pickups/counts");
      expect(storeCounts.status).toBe(200);
      expect(storeCounts.body.counts).toEqual({ today: 1, upcoming: 1, completed: 1 });
    });

    it("is the store's: a restaurant gets 403", async () => {
      const response = await restaurant.get("/api/orders/pickups/counts");
      expect(response.status).toBe(403);
      expect(response.body.error).toBe("You do not have the required role for this action.");
    });
  });

  describe("POST /api/orders/:id/complete", () => {
    it("marks a Confirmed order Completed and notifies the restaurant", async () => {
      const product = await createProduct(store);
      const id = await insertItem(product.id, RESTAURANT_A, { days: -1 });

      expect((await itemOrderAction(store, id, "prepared")).status).toBe(200);
      const response = await itemOrderAction(store, id, "complete");
      expect(response.status).toBe(200);
      expect(response.body.message).toBe("Order marked as picked up.");
      const row = await itemRow(id);
      expect(row.status).toBe("Completed");
      expect(row.picked_up_at).not.toBeNull();
      expect(await notificationTypes(RESTAURANT_A)).toContain("ORDER_COMPLETED");

      const again = await itemOrderAction(store, id, "complete");
      expect(again.status).toBe(400);
      expect(again.body.error).toBe("Only accepted orders can be marked as picked up.");
    });

    it("keeps the picked-up quantity out of stock", async () => {
      const product = await createProduct(store, { quantity: 10 });
      const id = await orderOne(restaurant, product.id, 6);
      await acceptItem(store, id);
      expect(await availableQuantity(product.id)).toBe(4);

      await handOverItem(store, id);
      expect(await availableQuantity(product.id)).toBe(4);

      const tooMuch = await restaurant.post("/api/orders").send({
        pickup_at: laterToday(),
        accept_partial: false,
        items: [{ product_id: product.id, quantity: 5, unit_price: 5 }],
      });
      expect(tooMuch.status).toBe(409);
      expect(tooMuch.body.lines).toMatchObject([{ kind: "QUANTITY_REDUCED", available: 4 }]);
    });

    it.each(["Pending", "Rejected", "Cancelled"])("returns 400 for a %s order", async (status) => {
      const product = await createProduct(store);
      const id = await insertItem(product.id, RESTAURANT_A, { status });
      const response = await itemOrderAction(store, id, "complete");
      expect(response.status).toBe(400);
      expect(await itemRow(id)).toMatchObject({ status });
    });

    it("returns 404 for another store and 403 for a restaurant", async () => {
      const otherStore = await registerAndLogin(STORE_B, "STORE");
      const product = await createProduct(store);
      const id = await insertItem(product.id, RESTAURANT_A);

      const foreign = await itemOrderAction(otherStore, id, "complete");
      expect(foreign.status).toBe(404);
      expect(foreign.body.error).toBe("Order not found.");
      expect((await itemOrderAction(restaurant, id, "complete")).status).toBe(403);
      expect((await itemRow(id)).status).toBe("Confirmed");
    });

    it("returns 404 for a missing order", async () => {
      const response = await store.post("/api/orders/999999/complete");
      expect(response.status).toBe(404);
      expect(response.body.error).toBe("Order not found.");
    });
  });
});
