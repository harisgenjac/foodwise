// Arranging data through the API: whatever a test needs but does not test (a product to order,
// a fresh account) is created here, and the behaviour under test is clicked through the UI.
// An APIRequestContext sends no Origin or Referer, so the server's origin check lets it through.
import { expect, request, type APIRequestContext, type APIResponse } from "@playwright/test";
import { API_URL, PASSWORD, runId, storageState, type SeededRole } from "./accounts.js";
import { isoDate } from "./dates.js";
import { skipUnlessPickupAhead } from "./timeGuard.js";

// The JSON body of a successful response; fails the test with the server's answer otherwise.
export const ok = async <T>(response: APIResponse): Promise<T> => {
  expect(response.ok(), `${response.url()} → ${response.status()} ${await response.text()}`).toBe(true);
  return (await response.json()) as T;
};

// An API client with a seeded role's session (from the setup project).
export const apiAs = (role: SeededRole) => request.newContext({ baseURL: API_URL, storageState: storageState(role) });

// An API client logged in as any account.
const apiLogin = async (email: string, password: string) => {
  const api = await request.newContext({ baseURL: API_URL });
  await ok(await api.post("/api/auth/login", { data: { email, password } }));
  return api;
};

const cityId = async (api: APIRequestContext, name: string) => {
  const { cities } = await ok<{ cities: { id: number; name: string }[] }>(await api.get("/api/cities"));
  const city = cities.find((row) => row.name === name);
  if (!city) throw new Error(`City ${name} is missing.`);
  return city.id;
};

type NewProduct = {
  name: string;
  quantity?: number;
  category?: string;
  unit?: string;
  original_price?: number;
  discounted_price?: number;
  expiry_date?: string;
  // "suggested:<key>" or an upload; none by default (the generic image).
  image_url?: string;
};

// Publishes a product as a store (costs the store 1 credit). Defaults: Dairy, 4 → 2 KM, 10 kg,
// expiring in 3 days.
export const createProduct = async (api: APIRequestContext, product: NewProduct) => {
  const { product: created } = await ok<{ product: { id: number } }>(
    await api.post("/api/products", {
      data: {
        category: "Dairy",
        original_price: 4,
        discounted_price: 2,
        quantity: 10,
        unit: "kg",
        expiry_date: isoDate(3),
        ...product,
      },
    }),
  );
  return created;
};

// Publishes a free donation as a store or restaurant (donations cost no credits). Defaults: Dairy,
// 5 kg worth 4 KM each, last day in 3 days.
export const createDonation = async (api: APIRequestContext, name: string) => {
  const { donation } = await ok<{ donation: { id: number } }>(
    await api.post("/api/donations", {
      data: {
        donation_type: "FREE",
        name,
        category: "Dairy",
        quantity: 5,
        unit: "kg",
        original_price: 4,
        expiry_date: isoDate(3),
      },
    }),
  );
  return donation;
};

// Sets or clears an account's pin on the map through its own profile, keeping the rest of it.
export const setPin = async (api: APIRequestContext, location: { latitude: number; longitude: number } | null) => {
  const { user } = await ok<{ user: Record<string, unknown> }>(await api.get("/api/users/me"));
  const fields = ["first_name", "last_name", "business_name", "city_id", "phone", "address"] as const;
  const data = Object.fromEntries(fields.map((field) => [field, user[field]]));
  await ok(await api.put("/api/users/me", { data: { ...data, location } }));
};

// setPin for a seeded account.
export const setPinAs = async (role: SeededRole, location: { latitude: number; longitude: number } | null) => {
  const api = await apiAs(role);
  await setPin(api, location);
  await api.dispose();
};

// The logged-in account's own id.
export const myId = async (api: APIRequestContext) => {
  const { user } = await ok<{ user: { id: number } }>(await api.get("/api/users/me"));
  return user.id;
};

// Sends a one-item order as a restaurant (restaurants pay no credits) at the product's current
// price, with partial fulfilment off; pickup today (the only day a pickup can be) at 23:59 unless a
// time is given. Skips the calling test when the pickup is less than ORDER_ANSWER_MINUTES away (a
// Pending order is rejected automatically at its pickup time): for 23:59, from 23:50.
export const sendOrder = async (api: APIRequestContext, productId: number, quantity: number, pickupTime = "23:59") => {
  skipUnlessPickupAhead(pickupTime);
  const pickupDate = isoDate(0);
  const { product } = await ok<{ product: { discounted_price: string } }>(await api.get(`/api/products/${productId}`));
  const { order } = await ok<{ order: { id: number; code: string } }>(
    await api.post("/api/orders", {
      data: {
        pickup_at: `${pickupDate}T${pickupTime}`,
        accept_partial: false,
        items: [{ product_id: productId, quantity, unit_price: product.discounted_price }],
      },
    }),
  );
  return order;
};

// The code of the restaurant's order that contains `productName` (shown as #K7PM), to find its
// notifications and emails.
export const orderCode = async (api: APIRequestContext, productName: string) => {
  const { orders } = await ok<{ orders: { code: string }[] }>(
    await api.get(`/api/orders/mine?name=${encodeURIComponent(productName)}`),
  );
  expect(orders, `one order with ${productName}`).toHaveLength(1);
  return orders[0]!.code;
};

// Sends one order of several products of one store straight through the API (the screens send it
// from the cart), each at its shown price, pickup today at 23:59. Skips the calling test from 23:50,
// like sendOrder.
export const sendOrderOf = async (
  api: APIRequestContext,
  lines: { productId: number; quantity: number; unitPrice: number }[],
  acceptPartial = true,
) => {
  skipUnlessPickupAhead("23:59");
  const { order } = await ok<{ order: { id: number; code: string } }>(
    await api.post("/api/orders", {
      data: {
        pickup_at: `${isoDate(0)}T23:59`,
        accept_partial: acceptPartial,
        items: lines.map((line) => ({ product_id: line.productId, quantity: line.quantity, unit_price: line.unitPrice })),
      },
    }),
  );
  return order;
};

// Sends a one-item delivery order as a restaurant (today, as soon as possible, to its pin) at the
// product's current price, with partial fulfilment off. Both parties need a pin.
export const sendDeliveryOrder = async (api: APIRequestContext, productId: number, quantity: number) => {
  const { product } = await ok<{ product: { discounted_price: string } }>(await api.get(`/api/products/${productId}`));
  const { order } = await ok<{ order: { id: number; code: string } }>(
    await api.post("/api/orders", {
      data: {
        fulfilment_method: "DELIVERY",
        accept_partial: false,
        items: [{ product_id: productId, quantity, unit_price: product.discounted_price }],
      },
    }),
  );
  return order;
};

// The store's side of an order: accept every item, or mark it picked up. A delivery order also
// needs the time the goods will be ready (today), which books the delivery.
export const acceptOrder = async (api: APIRequestContext, orderId: number, readyAt?: Date) => {
  const { order } = await ok<{ order: { items: { id: number }[] } }>(await api.get(`/api/orders/${orderId}`));
  return ok(
    await api.post(`/api/orders/${orderId}/decision`, {
      data: {
        items: order.items.map((item) => ({ item_id: item.id, action: "ACCEPT" })),
        ...(readyAt ? { ready_at: readyAt.toISOString() } : {}),
      },
    }),
  );
};
// The store records an amount sold in its own shop ("Sold in shop"), which lowers the free quantity.
export const recordShopSale = async (api: APIRequestContext, productId: number, quantity: number) =>
  ok(await api.post(`/api/products/${productId}/shop-sales`, { data: { quantity } }));

// The store changes a product's discounted price (quantity and expiry date stay as published).
export const setProductPrice = async (api: APIRequestContext, productId: number, discountedPrice: number) => {
  const { product } = await ok<{ product: Record<string, unknown> }>(await api.get(`/api/products/${productId}`));
  const fields = ["name", "description", "category", "original_price", "quantity", "unit", "expiry_date"] as const;
  const data = Object.fromEntries(fields.filter((field) => product[field] != null).map((field) => [field, product[field]]));
  return ok(await api.put(`/api/products/${productId}`, { data: { ...data, discounted_price: discountedPrice } }));
};

// The store marks an accepted order ready in Priprema (a pickup needs it before the handover).
export const prepareOrder = async (api: APIRequestContext, orderId: number) =>
  ok(await api.post(`/api/orders/${orderId}/prepared`));

// The store hands a pickup over: marks it ready in Priprema first, then picked up.
export const completeOrder = async (api: APIRequestContext, orderId: number) => {
  await prepareOrder(api, orderId);
  return ok(await api.post(`/api/orders/${orderId}/complete`));
};

// Plays the mock courier for an accepted delivery order (the server's dev-only route, which the
// e2e server has: it does not run in production). The pickup makes the order InDelivery, the
// delivery completes it.
// The mock's courier is random (a name, a phone, a vehicle, a photo or none): read it from the
// returned order. `options`: photo (courier_assigned), failure_code (failed), minutes (estimate).
export interface SimulatedOrder {
  order: {
    delivery: {
      status: string;
      courier_name: string | null;
      courier_phone: string | null;
      courier_vehicle: string | null;
      estimated_delivery_at: string | null;
      tracking_url: string | null;
    };
  };
}
export const simulateCourier = async (
  api: APIRequestContext,
  orderId: number,
  event: "courier_assigned" | "picked_up" | "delivered" | "failed" | "cancelled" | "estimate",
  options: { photo?: boolean; failure_code?: string; minutes?: number } = {},
) => ok<SimulatedOrder>(await api.post(`/api/delivery/mock/orders/${orderId}/simulate`, { data: { event, ...options } }));

// The restaurant withdraws its Pending order. For cleanup: the seeded restaurant is shared, and
// orders left Pending count towards its limit of 10.
export const cancelOrder = async (api: APIRequestContext, orderId: number) =>
  ok(await api.post(`/api/orders/${orderId}/cancel`));

// A new store (or restaurant) in Visoko with a complete profile, its own password set and no plan,
// logged in. For tests that need a state the shared seeded accounts lose after one run (here: no
// plan yet), so the test survives retries and --repeat-each.
export const createStoreWithoutPlan = async (role: "STORE" | "RESTAURANT" = "STORE") => {
  const id = runId();
  const store = {
    email: `e2e-${role.toLowerCase()}-${id}@josvrijedi.test`,
    firstName: "Lejla",
    lastName: "Prodavac",
    businessName: `${role === "STORE" ? "E2E Market" : "E2E Bistro"} ${id}`,
  };
  const temporaryPassword = `Privremena-${id}`;

  const admin = await apiAs("admin");
  const { user } = await ok<{ user: { id: number } }>(
    await admin.post("/api/admin/users", {
      data: { role, email: store.email, password: temporaryPassword },
    }),
  );
  await ok(
    await admin.put(`/api/admin/users/${user.id}/profile`, {
      data: {
        first_name: store.firstName,
        last_name: store.lastName,
        business_name: store.businessName,
        city_id: await cityId(admin, "Visoko"),
        address: "Čaršijska 3",
        phone: "061 222 333",
      },
    }),
  );
  await admin.dispose();

  const api = await apiLogin(store.email, temporaryPassword);
  await ok(
    await api.put("/api/users/me/password", {
      data: { current_password: temporaryPassword, new_password: PASSWORD },
    }),
  );
  const session = await api.storageState();
  await api.dispose();
  return { ...store, storageState: session };
};

// A pending subscription request for this month (plan Standard) from an account made by
// createStoreWithoutPlan, for the admin's credit request list.
export const requestSubscription = async (session: Awaited<ReturnType<typeof createStoreWithoutPlan>>["storageState"]) => {
  const api = await request.newContext({ baseURL: API_URL, storageState: session });
  const { plans } = await ok<{ plans: { id: number; name: string }[] }>(await api.get("/api/credits/plans"));
  const standard = plans.find((plan) => plan.name === "Standard");
  expect(standard, "plan Standard").toBeDefined();
  const { request: created } = await ok<{ request: { id: number } }>(
    await api.post("/api/credits/requests", {
      data: { request_type: "SUBSCRIPTION", plan_id: standard!.id, period: "current", auto_renew: false },
    }),
  );
  await api.dispose();
  return created;
};
