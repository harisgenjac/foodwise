import type { ReactElement } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { AxiosError, AxiosHeaders } from "axios";
import api from "../api/axios.js";
import i18n from "../i18n/config.js";
import { AuthProvider } from "../context/AuthContext.jsx";
import type { Notification } from "../context/NotificationsContext.js";
import type {
  Cart,
  CartLine,
  City,
  CreditSummary,
  DonationOffer,
  Order,
  OrderDetails,
  OrderItem,
  Product,
  User,
} from "../types/index.js";

export const apiMock = vi.mocked(api);
export const t = i18n.t.bind(i18n);

// A rejected axios call as the server sends it: `{ error }` with a status.
// The server's 402 when a product or order needs a credit the user does not have.
export const creditError = (hasActiveSubscription: boolean) =>
  new AxiosError("Request failed", "402", undefined, undefined, {
    status: 402,
    statusText: "",
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: {
      error: "Not enough credits.",
      code: "INSUFFICIENT_CREDITS",
      hasActiveSubscription,
      actionUrl: hasActiveSubscription ? "/my-profile#topup" : "/my-profile#subscription",
    },
  });

export const axiosError = (status: number, error = "Greška") =>
  new AxiosError("Request failed", String(status), undefined, undefined, {
    status,
    statusText: "",
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { error },
  });

type MockResponse = unknown | Error | ((params: unknown) => unknown);

// Answers api.get by URL; a value is returned as `data`, an Error is thrown, a function gets the query params
// (and may return a promise, to control when the response arrives).
export const mockGet = (routes: Record<string, MockResponse>) => {
  apiMock.get.mockImplementation(async (url: string, config?: { params?: unknown }) => {
    if (!(url in routes)) throw new Error(`Unmocked GET ${url}`);
    const response = routes[url];
    if (response instanceof Error) throw response;
    return { data: typeof response === "function" ? await response(config?.params) : response };
  });
};

// Shows where the router ended up, for asserting redirects and navigation.
export function LocationDisplay() {
  const location = useLocation();
  return (
    <div data-testid="location">
      {location.pathname}
      {location.search}
    </div>
  );
}

interface RenderOptions {
  // The URL the test starts on and the route pattern the element is mounted at.
  route?: string;
  path?: string;
  // The logged-in user, or null for a visitor (/users/me then answers 401).
  user?: User | null;
  get?: Record<string, MockResponse>;
  // Router location state for the first entry (what navigate(..., { state }) would pass).
  state?: unknown;
}

export function renderWithProviders(
  ui: ReactElement,
  { route = "/", path = "/", user = null, get = {}, state }: RenderOptions = {},
) {
  mockGet({
    "/users/me": user ? { user } : axiosError(401, "Niste prijavljeni."),
    "/cities": { cities: CITIES },
    // Not the demo site, unless a test says so.
    "/config": { config: { demoMode: false } },
    // The layout loads a restaurant's cart on every page.
    "/cart": { cart: makeCart([]) },
    ...get,
  });
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[state === undefined ? route : { pathname: route, state }]}>
        <Routes>
          <Route path={path} element={ui} />
          <Route path="*" element={<LocationDisplay />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

// A short city list for CitySelect, in the server's (Bosnian alphabetical) order, with the centres.
export const CITIES: City[] = [
  { id: 1, name: "Sarajevo", latitude: 43.8563, longitude: 18.4131 },
  { id: 2, name: "Tuzla", latitude: 44.5384, longitude: 18.6671 },
  { id: 3, name: "Zenica", latitude: 44.2017, longitude: 17.9078 },
  { id: 4, name: "Žepče", latitude: 44.4267, longitude: 18.0378 },
];

export const makeUser = (overrides: Partial<User> = {}): User => ({
  id: 1,
  first_name: "Amir",
  last_name: "Hodžić",
  email: "amir@test.com",
  role: "RESTAURANT",
  ...overrides,
});

export const makeProduct = (overrides: Partial<Product> = {}): Product => ({
  id: 10,
  store_id: 2,
  name: "Piletina",
  description: "Svježa piletina",
  category: "Meat",
  image_url: "suggested:meat",
  original_price: "10.00",
  discounted_price: "5.00",
  quantity: "8",
  available_quantity: "8",
  unit: "kg",
  expiry_date: "2030-01-01",
  status: "Available",
  created_at: "2030-01-01T00:00:00.000Z",
  updated_at: "2030-01-01T00:00:00.000Z",
  days_until_expiry: 3,
  business_name: "Market Centar",
  city: "Sarajevo",
  ...overrides,
});

export const makeCartLine = (overrides: Partial<CartLine> = {}): CartLine => ({
  product_id: 1,
  name: "Piletina",
  category: "Meat",
  image_url: null,
  unit: "kg",
  expiry_date: "2030-01-10",
  original_price: "10.00",
  discounted_price: "5.00",
  quantity: "2",
  unit_price_seen: "5.00",
  available_quantity: "10",
  added_at: "2026-11-13T10:00:00.000Z",
  ...overrides,
  flags: {
    unavailable: false,
    unavailable_reason: null,
    quantity_exceeds: false,
    price_lowered: false,
    price_raised: false,
    ...overrides.flags,
  },
});

export const makeCart = (items: CartLine[] = [makeCartLine()], overrides: Partial<Cart> = {}): Cart => ({
  store:
    items.length > 0
      ? {
          id: 2,
          business_name: "Prodavnica Brezik",
          orders_paused: false,
          orders_paused_until: null,
          logo_url: null,
          address: "Ferhadija 5",
          city: "Sarajevo",
          distance_km: 2.1,
          pickup_schedule: null,
          delivery_enabled: true,
        }
      : null,
  items,
  totals: { lines: items.length, total: "10.00" },
  pending_orders: 0,
  max_pending_orders: 10,
  ...overrides,
});

export const makeOrderItem = (overrides: Partial<OrderItem> = {}): OrderItem => ({
  id: 40,
  product_id: 10,
  product_name: "Piletina",
  category: "Meat",
  image_url: "suggested:meat",
  unit: "kg",
  quantity: "2",
  ordered_quantity: "2",
  unit_price: "5.00",
  status: "Pending",
  ...overrides,
});

// A Pending one-item order (#K7PM, 2 kg Piletina at 5 KM) as the lists return it.
export const makeOrder = (overrides: Partial<Order> = {}): Order => ({
  id: 20,
  code: "K7PM",
  status: "Pending",
  fulfilment_method: "PICKUP",
  pickup_at: "2030-01-01T10:00:00.000Z",
  accept_partial: true,
  decided_at: null,
  picked_up_at: null,
  created_at: "2030-01-01T00:00:00.000Z",
  updated_at: "2030-01-01T00:00:00.000Z",
  store_id: 2,
  restaurant_id: 1,
  auto_reject_at: null,
  item_count: 1,
  accepted_count: 0,
  ordered_total: "10.00",
  total: "10.00",
  is_partial: false,
  items: [makeOrderItem()],
  business_name: "Market Centar",
  city: "Sarajevo",
  ...overrides,
});

// GET /orders/:id for an order made by makeOrder.
export const makeOrderDetails = (overrides: Partial<OrderDetails> = {}): OrderDetails => {
  const { business_name: _business, city: _city, ...order } = makeOrder();
  return {
    ...order,
    send_changes: [],
    store: { id: 2, business_name: "Market Centar", city: "Sarajevo", address: "Titova 1", phone: "033 111 222", pickup_schedule: null, logo_url: null },
    restaurant: { id: 1, business_name: "Restoran Ukus", city: "Sarajevo", address: "Ferhadija 2", phone: "061 222 333", pickup_schedule: null, logo_url: null },
    history: [],
    steps: {
      sent_at: "2030-01-01T00:00:00.000Z",
      decision: null,
      decided_at: null,
      courier_assigned_at: null,
      courier_picked_up_at: null,
      delivered_at: null,
      delivery_failed_at: null,
      switched_to_pickup_at: null,
      picked_up_at: null,
      cancelled_at: null,
      cancelled_by: null,
      finished_at: null,
    },
    ...overrides,
  };
};

export const makeNotification = (overrides: Partial<Notification> = {}): Notification => ({
  id: 30,
  user_id: 1,
  type: "PRODUCT_SOLD_OUT",
  message: "Piletina is sold out.",
  is_read: false,
  created_at: new Date().toISOString(),
  product_id: 10,
  product_name: "Piletina",
  unit: "kg",
  ...overrides,
});

// A store's notification about a new order.
export const makeOrderNotification = (overrides: Partial<Notification> = {}): Notification =>
  makeNotification({
    type: "ORDER_CREATED",
    message: "New order #K7PM: 1 item.",
    order_id: 20,
    order_code: "K7PM",
    order_item_count: 1,
    order_store_name: "Market Centar",
    order_restaurant_name: "Restoran Ukus",
    product_id: null,
    product_name: null,
    unit: null,
    ...overrides,
  });

export const makeDonation = (overrides: Partial<DonationOffer> = {}): DonationOffer => ({
  id: 30,
  donor_id: 2,
  source_product_id: null,
  donation_type: "FREE",
  name: "Hljeb",
  description: "Jučerašnji hljeb",
  category: "Bakery",
  quantity: "20",
  unit: "kom",
  original_price: "2",
  donation_price: null,
  expiry_date: "2030-01-01",
  pickup_from: null,
  pickup_until: null,
  allergens: [],
  serving_temperature: null,
  image_url: null,
  status: "Available",
  created_at: "2030-01-01T00:00:00.000Z",
  updated_at: "2030-01-01T00:00:00.000Z",
  ...overrides,
});

// GET /credits/me: an active Standard subscription with 50 credits, 10 used.
export const makeCreditSummary = (overrides: Partial<CreditSummary> = {}): CreditSummary => ({
  periodStart: "2030-01-01",
  periodEnd: "2030-01-31",
  subscription: {
    id: 1,
    plan_id: 2,
    plan_name: "Standard",
    credits_per_period: 50,
    period_month: "2030-01-01",
    auto_renew: false,
  },
  hasActiveSubscription: true,
  total: 50,
  used: 10,
  available: 40,
  nextSubscription: null,
  pendingRequests: [],
  managedByCompany: false,
  companyName: null,
  ...overrides,
});

// Opens the list FilterDrawer ("Filteri") and returns queries inside it.
export async function openFilters() {
  await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${t("listFilters.button")}`) }));
  return within(screen.getByRole("dialog", { name: t("listFilters.title") }));
}

// Closes the open FilterDrawer with "Zatvori".
export const closeFilters = () =>
  userEvent.click(within(screen.getByRole("dialog", { name: t("listFilters.title") })).getByRole("button", { name: t("listFilters.close") }));
