export interface Product {
  id: number;
  store_id: number;
  name: string;
  description: string;
  category: string;
  // The product's own image: null, "suggested:<key>" or an upload (see utils/productImages.ts).
  image_url: string | null;
  original_price: string;
  discounted_price: string;
  quantity: string;
  unit: string;
  expiry_date: string;
  status: "Available" | "Sold" | "Expired" | "Removed";
  created_at: string;
  updated_at: string;
  available_quantity?: string;
  // What the store sold in its own shop ("Sold in shop"); only for the store, on its product details
  // and my products (DECIMAL as a string).
  sold_in_shop?: string;
  // Only for the store: what Pending orders hold, and what its till sold of that (the shop's
  // shortage, which those orders must give up when the store decides).
  pending_quantity?: string;
  shop_shortage?: string;
  days_until_expiry?: number;
  // For a restaurant: straight-line km from its city to the store's (null without a city on either side).
  distance_km?: number | null;
  business_name?: string;
  // The store's chain (a branch's company) on the marketplace and product details; null otherwise.
  company_name?: string | null;
  city?: string;
  // Only on GET /products/:id.
  store_address?: string | null;
  store_phone?: string | null;
  store_pickup_schedule?: Schedule | null;
}

// One "Sold in shop" entry (GET /products/:id/shop-sales).
export interface ShopSale {
  id: number;
  quantity: string;
  created_at: string;
  created_by_email: string | null;
}

// InDelivery: the courier has the goods of a delivery order and has not delivered them yet.
export type OrderStatus = "Pending" | "Confirmed" | "InDelivery" | "Completed" | "Rejected" | "Cancelled";
export type ChangeReason = "NOT_ENOUGH_STOCK" | "QUALITY" | "OTHER";
export type SendChangeKind = "QUANTITY_REDUCED" | "PRICE_LOWERED" | "NOT_SENT_SOLD_OUT" | "NOT_SENT_PRICE_RAISED";

// One line of an order (a row of the items table). `quantity` is what the store accepted (the
// ordered quantity while Pending); NUMERIC values arrive as strings.
export interface OrderItem {
  id: number;
  product_id: number;
  product_name: string;
  category: string;
  // The product's own image (see Product.image_url).
  image_url: string | null;
  unit: string;
  quantity: string;
  ordered_quantity: string;
  unit_price: string;
  status: OrderStatus;
  // The store's reason for a rejected or reduced line (the lists and GET /orders/:id).
  change_reason?: ChangeReason | null;
  change_note?: string | null;
  // Only on GET /orders/:id.
  decided_at?: string | null;
  picked_up_at?: string | null;
  original_price?: string;
  expiry_date?: string;
  // Only for the store and the admin on GET /orders/:id: what the store's till sold of the
  // product beyond the free quantity (the item can accept at most its quantity minus this).
  shop_shortage?: string;
}

// What sending changed on a line (orders.send_changes and the send response's `changes`).
export interface SendChange {
  product_id: number;
  name: string;
  unit: string;
  kind: SendChangeKind;
  requested: number;
  sent: number;
  old_price: number;
  new_price: number;
}

export type FulfilmentMethod = "PICKUP" | "DELIVERY";

export type DeliveryStatus = "CREATED" | "COURIER_ASSIGNED" | "PICKED_UP" | "DELIVERED" | "FAILED" | "CANCELLED";

// The delivery of an accepted delivery order. FAILED: it could not be arranged (no price,
// failure_reason is a code such as OUT_OF_ZONE) or the courier failed (failure_reason is the
// provider's text); CANCELLED: the provider or an admin cancelled it. Status changes come from the
// provider's webhooks; picked_up_at and delivered_at are the courier's times (picked_up_at set on a
// failed delivery: it failed after the pickup).
// The courier's vehicle, as the delivery service reports it.
export type CourierVehicle = "BICYCLE" | "SCOOTER" | "CAR";

// Why the delivery service says a delivery failed or was cancelled (failure_reason is its text).
export type DeliveryFailureCode = "NO_COURIER" | "OUT_OF_ZONE" | "CANCELLED_BY_SERVICE" | "RECIPIENT_CLOSED" | "OTHER";

export interface OrderDelivery {
  status: DeliveryStatus;
  price: string | null;
  cash_to_collect: string | null;
  // The delivery service's current exact estimates: the courier at the store, and at the restaurant.
  estimated_pickup_at: string | null;
  estimated_delivery_at: string | null;
  courier_name: string | null;
  courier_phone: string | null;
  // The courier's photo (an absolute URL, or null) and vehicle, once one is assigned.
  courier_photo_url?: string | null;
  courier_vehicle?: CourierVehicle | null;
  // Set once a courier is assigned: the delivery service's page (the dev tracking page with the mock).
  tracking_url: string | null;
  // The service's code for a failure or cancel on its side; null for one that is ours (the delivery
  // could not be booked: failure_reason holds our code, e.g. OUT_OF_ZONE; or an admin cancelled it:
  // CANCELLED_BY_ADMIN).
  failure_code?: DeliveryFailureCode | null;
  failure_reason: string | null;
  // Failed or cancelled after the courier picked the goods up.
  failed_after_pickup?: boolean;
  picked_up_at?: string | null;
  delivered_at?: string | null;
  // When the goods are ready for the courier, when a courier was assigned, and when the delivery
  // failed or was cancelled (the steps on My orders).
  ready_at?: string | null;
  courier_assigned_at?: string | null;
  failed_at?: string | null;
}

// Why the cart cannot be delivered now (GET /cart/delivery, 409 DELIVERY_UNAVAILABLE).
export type DeliveryUnavailableReason =
  | "STORE_NO_DELIVERY"
  | "STORE_PAUSED"
  | "STORE_CLOSED"
  | "STORE_NO_LOCATION"
  | "RESTAURANT_NO_LOCATION"
  | "OUT_OF_ZONE"
  | "UNAVAILABLE";

// The cart's delivery option: the provider's estimate, or why there is none.
export interface CartDelivery {
  available: boolean;
  reason?: DeliveryUnavailableReason;
  price?: string;
  estimated_pickup_at?: string;
  estimated_delivery_at?: string;
  // A standard delivery's range in minutes, from the provider ("Stiže za oko 30–40 min").
  standard_minutes?: { min: number; max: number };
}

// A delivery order's mode: as soon as possible, or scheduled for a time today (delivery_time).
export type DeliveryMode = "STANDARD" | "SCHEDULED";

// An order as the lists return it (GET /orders/mine, /orders/store, /orders/pickups).
export interface Order {
  id: number;
  // 4 characters, shown as #K7PM (formatOrderCode); unique within its store.
  code: string;
  status: OrderStatus;
  fulfilment_method: FulfilmentMethod;
  // Local time; for a delivery, when the courier is expected at the store.
  pickup_at: string;
  // A delivery order: the restaurant's address when it was sent, the estimated delivery price
  // (the final one comes when the store accepts) and the estimated delivery time. Null for pickup.
  delivery_address?: string | null;
  delivery_fee_estimate?: string | null;
  delivery_estimated_at?: string | null;
  // A delivery order's mode, and a scheduled one's time (an ISO instant); null for pickup.
  delivery_mode?: DeliveryMode | null;
  delivery_time?: string | null;
  // A delivery order once accepted: when the store said it will be ready, and the delivery the
  // acceptance created (null before, and for pickup).
  ready_at?: string | null;
  delivery?: OrderDelivery | null;
  accept_partial: boolean;
  decided_at: string | null;
  picked_up_at: string | null;
  // Priprema: when the store marked the order ready (null while it is being prepared; the store's
  // own mark, not shown to the restaurant).
  prepared_at?: string | null;
  // Accepted and its ready time (a delivery's ready time, a pickup's pickup time) is today: the order
  // is in the store's Priprema.
  in_preparation?: boolean;
  created_at: string;
  updated_at: string;
  store_id: number;
  restaurant_id: number;
  // While Pending: when the order is rejected automatically if the store does not answer (a delivery
  // order 15 minutes after sending, a pickup order at its pickup time); null once decided.
  auto_reject_at: string | null;
  item_count: number;
  accepted_count: number;
  // What the order sent, and the current amount (the accepted one after the decision).
  ordered_total: string;
  total: string;
  // Confirmed or Completed with an item reduced or rejected.
  is_partial: boolean;
  items: OrderItem[];
  // The other party (the store on the restaurant's lists, the restaurant on the store's).
  business_name?: string;
  city?: string | null;
  // The other party's logo (a branch without one: its company's); on the order lists and pickups.
  party_logo_url?: string | null;
  // The restaurant's phone, on the store's pickups and packing list.
  party_phone?: string | null;
  // Only on GET /orders/mine: the store's address.
  party_address?: string | null;
}

// An order on the store's packing list (GET /orders/packing): ready_time is local time, the ready
// time the store chose for a delivery or the pickup time for a pickup.
export interface PackingOrder extends Order {
  ready_time: string;
}

export interface OrderParty {
  id: number;
  business_name: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
  pickup_schedule: Schedule | null;
  logo_url: string | null;
}

// The Priprema marker rows of the history: the store marked the order ready, moved it back, or the
// courier took a delivery the store had not marked ready.
export type PreparedMarker = "Prepared" | "Unprepared" | "TakenUnprepared";

// One row of the order's timeline: the order's status (item_id null) or one item's.
export interface OrderHistoryEntry {
  id: number;
  item_id: number | null;
  from_status: OrderStatus | null;
  // A status, or a Priprema marker row (store and admin only; the order stays Confirmed).
  to_status: OrderStatus | PreparedMarker;
  source: "RESTAURANT" | "STORE" | "ADMIN" | "SYSTEM" | "PROVIDER";
  reason: string | null;
  created_at: string;
  product_name: string | null;
}

// The store's decision as GET /orders/:id reports it (AUTO_REJECTED: the store did not answer in time).
export type OrderDecision = "ACCEPTED" | "PARTIALLY_ACCEPTED" | "REJECTED" | "AUTO_REJECTED";

// When each step of an order happened (GET /orders/:id), null for a step it has not reached.
export interface OrderSteps {
  sent_at: string;
  decision: OrderDecision | null;
  decided_at: string | null;
  courier_assigned_at: string | null;
  courier_picked_up_at: string | null;
  delivered_at: string | null;
  delivery_failed_at: string | null;
  // The restaurant picked the order up itself after a failed delivery.
  switched_to_pickup_at: string | null;
  // A pickup order picked up at the store.
  picked_up_at: string | null;
  cancelled_at: string | null;
  cancelled_by: OrderHistoryEntry["source"] | null;
  // When the order became Completed, Rejected or Cancelled.
  finished_at: string | null;
}

export type ProblemStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED";
export type DeliveryProblemReason = "LATE" | "MISSING_ITEM" | "DAMAGED" | "COURIER" | "PAYMENT" | "OTHER";
export type PickupProblemReason = "PICKUP_TIME" | "MISSING_ITEM" | "DAMAGED" | "STORE" | "OTHER";
export type ProblemReason = DeliveryProblemReason | PickupProblemReason;

// A restaurant's problem report on an order, with the admin's answer.
export interface OrderProblem {
  id: number;
  fulfilment_method: FulfilmentMethod;
  reason: ProblemReason;
  text: string | null;
  status: ProblemStatus;
  admin_reply: string | null;
  replied_at: string | null;
  resolved_at: string | null;
  created_at: string;
}

// One report on the admin's "Prijave problema" (GET /admin/problems).
export interface AdminOrderProblem extends OrderProblem {
  order_id: number;
  order_code: string;
  restaurant_id: number;
  restaurant_name: string | null;
  restaurant_email: string;
  store_id: number;
  store_name: string | null;
  store_email: string;
  resolved_by_email: string | null;
  updated_at: string;
}

export interface CourierRating {
  rating: number;
  comment: string | null;
  courier_name: string | null;
  created_at: string;
  // When the delivery service received it (null while it is retried).
  sent_at: string | null;
}

// GET /orders/:id: the order with both parties, the changes made at sending, the history and the
// times of its steps. The problem reports, the courier rating and what the restaurant can still do
// come only for the restaurant and the admin (whose can_* are always false).
export interface OrderDetails extends Omit<Order, "business_name" | "city"> {
  send_changes: SendChange[];
  store: OrderParty;
  restaurant: OrderParty;
  history: OrderHistoryEntry[];
  steps: OrderSteps;
  problems?: OrderProblem[];
  courier_rating?: CourierRating | null;
  // A problem can be reported until 48 hours after the order finished (problem_report_until).
  can_report_problem?: boolean;
  problem_report_until?: string | null;
  // A delivered delivery order's courier can be rated once, within 7 days (courier_rating_until).
  can_rate_courier?: boolean;
  courier_rating_until?: string | null;
}

// The mock delivery's tracking page in development (GET /delivery/mock/deliveries/:deliveryId).
export interface MockTracking {
  delivery: {
    delivery_id: string;
    order_id: number;
    order_code: string;
    delivery_address: string | null;
    store_name: string | null;
    restaurant_name: string | null;
    status: DeliveryStatus;
    ready_at: string;
    estimated_pickup_at: string | null;
    estimated_delivery_at: string | null;
    courier_name: string | null;
    courier_phone: string | null;
    courier_photo_url: string | null;
    courier_vehicle: CourierVehicle | null;
    courier_assigned_at: string | null;
    picked_up_at: string | null;
    delivered_at: string | null;
    failed_at: string | null;
    failure_code: DeliveryFailureCode | null;
    failure_reason: string | null;
    tracking_url: string | null;
  };
  history: {
    id: number;
    type: string;
    occurred_at: string;
    applied: boolean;
    estimated_pickup_at: string | null;
    estimated_delivery_at: string | null;
    failure_code: DeliveryFailureCode | null;
  }[];
  ratings: { rating: number; comment: string | null; received_at: string }[];
}

// COMPANY = a store chain's headquarters login (see Company).
export type Role = "STORE" | "RESTAURANT" | "ADMIN" | "COMPANY";

import type { Schedule, Weekday } from "../utils/schedule.js";

// One store on Search (GET /products/by-store): the store, how many of its offers match and its
// matches (all of them, up to the server's cap of 50).
export interface SearchStore {
  id: number;
  business_name: string;
  logo_url: string | null;
  company_name: string | null;
  city: string | null;
  distance_km: number | null;
  match_count: number;
  // The store takes no orders now (see StorePause).
  orders_paused: boolean;
  orders_paused_until: string | null;
  // Its open state from the weekly hours (the server's openStateAt), all null without hours:
  // open now and until when today, or closed and when it opens next (null when it never opens).
  open_now: boolean | null;
  closes_at: string | null;
  opens_at: string | null;
  opens_on: "today" | "tomorrow" | Weekday | null;
  products: Product[];
}

// A row of "Order now for less" on the restaurant home page (GET /products/home): a store with
// offers (a favourite, or one of the nearest) and its four offers that expire soonest.
export interface HomeStore {
  id: number;
  business_name: string;
  logo_url: string | null;
  company_name: string | null;
  city: string | null;
  // Straight-line km between the restaurant's and the store's map pins; null without either pin.
  distance_km: number | null;
  // The store's offers right now (the "All (N)" link).
  offer_count: number;
  is_favorite: boolean;
  // The order pause and the open state, as on SearchStore.
  orders_paused: boolean;
  orders_paused_until: string | null;
  open_now: boolean | null;
  closes_at: string | null;
  opens_at: string | null;
  opens_on: "today" | "tomorrow" | Weekday | null;
  products: Product[];
}

// A store's pause on new orders: on (until a time, or until the store switches it off) or off.
export interface StorePause {
  orders_paused: boolean;
  orders_paused_until: string | null;
}

// A store's order settings (PATCH /users/me/order-settings, GET /users/me, the admin's user).
export interface OrderSettings extends StorePause {
  delivery_enabled: boolean;
  preparation_minutes: number;
}

export interface User {
  id: number;
  // Null until the user fills in the profile (an admin creates accounts with only an email).
  first_name: string | null;
  last_name: string | null;
  email: string;
  role: Role;
  business_name?: string;
  logo_url?: string;
  address?: string;
  // The city's name (for display) and its id in the city list (for forms and filters).
  city?: string;
  city_id?: number | null;
  // On GET /users/stores and /users/stores/:id: km from the restaurant, between the two map pins
  // (one decimal), or between the two cities' centres (whole km) when either has no pin.
  distance_km?: number | null;
  // Weekly hours (utils/schedule.ts); null until entered. Pickup hours are a store's only.
  opening_schedule?: Schedule | null;
  pickup_schedule?: Schedule | null;
  // The pin on the map (My profile); null until the business sets it. On GET /users/me and the
  // admin's user details.
  latitude?: number | null;
  longitude?: number | null;
  // Only on GET /users/stores/:id: open now by the weekly hours (null without them).
  open_now?: boolean | null;
  description?: string;
  phone?: string;
  created_at?: string;
  // Only on GET /users/stores (COUNT, so a string).
  active_products?: string;
  // Only on GET /users/stores: the biggest discount of its offers in whole percent (0 without).
  max_discount?: number;
  // Set while the user still has a temporary password from an admin.
  must_change_password?: boolean;
  // The "Email notifications" switch on My profile (GET /users/me).
  email_notifications?: boolean;
  // A store's order settings: on GET /users/me, the admin's user and the store page (all four);
  // the pause also on the store list.
  delivery_enabled?: boolean;
  preparation_minutes?: number;
  orders_paused?: boolean;
  orders_paused_until?: string | null;
  // The last successful login; null = never logged in (admin user responses).
  last_login_at?: string | null;
  // The user's company: set for a COMPANY (headquarters) user, null otherwise for now.
  company_id?: number | null;
  company_name?: string | null;
  // Only on GET /users/me: the company's logo, shown as a COMPANY user's avatar.
  company_logo_url?: string | null;
  company_description?: string | null;
  // Only on the admin endpoints.
  is_blocked?: boolean;
  blocked_at?: string | null;
  blocked_reason?: string | null;
  // Only on the admin endpoints: the user's company is blocked (the user cannot sign in).
  company_is_blocked?: boolean;
  // Only on the admin endpoints: a branch deactivated by its headquarters or an admin.
  deactivated_at?: string | null;
}

// A store chain (GET /company/me for its headquarters, the admin's company endpoints).
export interface Company {
  id: number;
  name: string;
  description: string | null;
  logo_url: string | null;
  branch_count: number;
  // Only on GET /company/me: branches that are neither deactivated nor blocked.
  active_branch_count?: number;
  // Only on the admin endpoints.
  is_blocked?: boolean;
  blocked_at?: string | null;
  blocked_reason?: string | null;
  created_at?: string;
}

// A branch (a store of a company) as its headquarters sees it.
export type BranchStatus = "active" | "deactivated" | "blocked";

// A row of GET /company/branches.
export interface Branch {
  id: number;
  business_name: string;
  city: string | null;
  address: string | null;
  email: string;
  status: BranchStatus;
  active_products: number;
  pending_orders: number;
  created_at: string;
  // This credit month's plan (null without one) and credits.
  plan_name: string | null;
  credits_total: number;
  credits_used: number;
}

// GET /company/branches/:id: the profile (logo and description resolved) and this month's numbers.
export interface BranchDetails {
  branch: {
    id: number;
    email: string;
    first_name: string | null;
    last_name: string | null;
    business_name: string;
    city_id: number | null;
    city: string | null;
    address: string | null;
    phone: string | null;
    opening_schedule: Schedule | null;
    pickup_schedule: Schedule | null;
    logo_url: string | null;
    description: string | null;
    status: BranchStatus;
    deactivated_at: string | null;
    deactivated_by_email: string | null;
    must_change_password: boolean;
    last_login_at?: string | null;
    created_at: string;
  };
  stats: {
    active_products: number;
    pending_orders: number;
    orders_this_month: number;
    completed_this_month: number;
    saved_this_month: { kg: number; l: number; pieces: number };
    value_this_month: number;
  };
}

// A row of GET /admin/companies.
export interface AdminCompanyListItem {
  id: number;
  name: string;
  hq_email: string | null;
  branch_count: number;
  is_blocked: boolean;
  created_at: string;
}

// GET /admin/companies/:id. Branches come with the next step, so the list is empty for now.
export interface AdminCompanyDetails {
  company: Company;
  hqUsers: Pick<User, "id" | "email" | "first_name" | "last_name" | "phone" | "is_blocked" | "must_change_password" | "last_login_at" | "created_at">[];
  branches: {
    id: number;
    email: string;
    business_name: string | null;
    city: string | null;
    is_blocked: boolean;
    deactivated_at: string | null;
    status: BranchStatus;
    active_products: number;
    created_at: string;
  }[];
  actions: Pick<AdminAction, "id" | "action" | "reason" | "created_at" | "admin_email" | "target_user_id" | "target_business_name">[];
}

export interface Favorites {
  id: number;
  restaurant_id: number;
  store_id: number;
  created_at: string;
}

// Add/edit product form state; every field is the raw input string.
export interface ProductFormValues {
  name: string;
  description: string;
  category: string;
  original_price: string;
  discounted_price: string;
  quantity: string;
  unit: string;
  expiry_date: string;
  // "" for no image; otherwise like Product.image_url.
  image_url: string;
}

// One rejected row of a CSV product import; `row` is the line number in the file (the header is line 1).
export interface CsvRowError {
  row: number;
  error: string;
}

export interface ProductTemplate {
  id: number;
  store_id: number;
  name: string;
  description: string | null;
  category: string;
  unit: string;
  original_price: string | null;
  discounted_price: string | null;
  quantity: string | null;
  shelf_life_days: number | null;
  image_url: string | null;
  created_at: string;
  updated_at: string;
}

export type DonationType = "FREE" | "SPONSORED";

// A donation offer from a store or restaurant (GET /donations/mine, /donations/:id).
export interface DonationOffer {
  id: number;
  donor_id: number;
  // Set when the donation was moved from a marketplace product.
  source_product_id: number | null;
  donation_type: DonationType;
  name: string;
  description: string | null;
  category: string;
  quantity: string;
  unit: string;
  // Value of one unit; a SPONSORED donation's donor pays donation_price instead (null for FREE).
  original_price: string;
  donation_price: string | null;
  expiry_date: string;
  // "HH:MM:SS" or null.
  pickup_from: string | null;
  pickup_until: string | null;
  allergens: string[];
  serving_temperature: "HOT" | "COLD" | "FROZEN" | null;
  // Same values as Product.image_url (null: the category's generic image); a donation moved from a
  // product takes the product's image.
  image_url: string | null;
  status: "Available" | "Expired" | "Removed";
  created_at: string;
  updated_at: string;
  days_until_expiry?: number;
}

// Add/edit donation form state; inputs are raw strings, allergens a list of codes.
export interface DonationFormValues {
  donation_type: DonationType;
  name: string;
  description: string;
  category: string;
  quantity: string;
  unit: string;
  original_price: string;
  donation_price: string;
  expiry_date: string;
  pickup_from: string;
  pickup_until: string;
  allergens: string[];
  serving_temperature: string;
  // "" when the donation has no image of its own.
  image_url: string;
}

// The restaurant home page's stats (GET /stats/my-impact), all numbers: food saved in kg (litres
// counted as kilograms, pieces left out), the CO₂ estimate in kg and the savings in KM, over the
// restaurant's own picked-up items (zeros before its first pickup).
export interface RestaurantImpact {
  food_kg: number;
  co2_kg: number;
  savings: number;
}

// The store home page's stats (GET /stats/my-impact as a store), over what restaurants picked up
// from it: `revenue` is "back in the till", the agreed prices × quantities.
export interface StoreImpact {
  food_kg: number;
  co2_kg: number;
  revenue: number;
}

// The store home page's lists and "Danas" counts (GET /stats/store-home). Each accepted order is
// in at most one card: to_prepare (ready today, that time ahead) or hand_over (that time passed).
export interface StoreHomeToday {
  pending: number;
  // The closest automatic rejection of a Pending order.
  first_deadline: string | null;
  to_prepare: number;
  first_ready_at: string | null;
  hand_over_courier: number;
  hand_over_pickup: number;
  expiring_today: number;
}

// A product of the store home's "Expiring soon": what is free and what open orders hold.
export interface StoreHomeProduct extends Product {
  reserved_quantity: string;
}

export interface StoreHomeData {
  today: StoreHomeToday;
  orders: Order[];
  products: StoreHomeProduct[];
}

// Admin panel (GET /admin/*). Counts arrive as numbers.
export interface AdminStats {
  users: { stores: number; restaurants: number; admins: number; blocked: number; incomplete_profiles: number };
  products: { active: number; sold: number; expired: number; removed: number };
  orders: Record<OrderStatus, number>;
  saved: { kg: number; l: number; pieces: number; value: number; savings: number };
  donations: { available: number; expired: number; removed: number };
  // Subscriptions and credits of the current credit month.
  credits: {
    period_start: string;
    active_subscriptions: number;
    by_plan: { plan: string; count: number }[];
    auto_renew: number;
    next_month_subscriptions: number;
    without_subscription: number;
    pending_requests: number;
    credits_used: number;
  };
}

export type AdminActionType =
  | "CREATE_USER"
  | "RESET_PASSWORD"
  | "BLOCK_USER"
  | "UNBLOCK_USER"
  | "REMOVE_PRODUCT"
  | "REMOVE_DONATION"
  | "CANCEL_ORDER"
  | "UPDATE_PROFILE"
  | "CREATE_ANNOUNCEMENT"
  | "END_ANNOUNCEMENT"
  | "APPROVE_CREDIT_REQUEST"
  | "REJECT_CREDIT_REQUEST"
  | "ADJUST_CREDITS"
  | "CREATE_COMPANY"
  | "UPDATE_COMPANY"
  | "BLOCK_COMPANY"
  | "UNBLOCK_COMPANY"
  | "DEACTIVATE_BRANCH"
  | "REACTIVATE_BRANCH"
  | "ATTACH_BRANCH"
  | "SEND_INVITATION"
  | "RESEND_INVITATION"
  | "SEND_PASSWORD_RESET_LINK";

export interface AdminAction {
  id: number;
  action: AdminActionType;
  reason: string | null;
  created_at: string;
  admin_id?: number;
  admin_email: string;
  target_user_id?: number | null;
  target_email?: string | null;
  target_business_name?: string | null;
  target_product_id: number | null;
  product_name: string | null;
  target_donation_id: number | null;
  donation_name: string | null;
  target_announcement_id?: number | null;
  announcement_title?: string | null;
  target_company_id?: number | null;
  company_name?: string | null;
}

// What a user did to their own account, without an admin (GET /admin/users/:id `events`).
export type AccountEventType = "PASSWORD_RESET_REQUESTED" | "PASSWORD_RESET" | "INVITATION_ACCEPTED";

export interface AccountEvent {
  id: number;
  event: AccountEventType;
  ip: string | null;
  created_at: string;
}

export type AnnouncementAudience = "ALL" | "STORE" | "RESTAURANT";

// GET /announcements/active; the English texts are optional and fall back to Bosnian.
export interface Announcement {
  id: number;
  title_bs: string;
  body_bs: string;
  title_en: string | null;
  body_en: string | null;
  created_at: string;
}

export interface AdminAnnouncement extends Announcement {
  audience: AnnouncementAudience;
  expires_at: string | null;
  ended_at: string | null;
  admin_email: string;
  is_active: boolean;
  recipients: number;
  dismissed: number;
}

export interface AdminUserCounts {
  products: number;
  active_products: number;
  orders: number;
  pending_orders: number;
  completed_orders: number;
  donations: number;
}

export interface AdminProduct {
  id: number;
  store_id: number;
  name: string;
  category: string;
  quantity: string;
  // The free quantity (orders and shop sales taken off); below 0 never shown.
  available_quantity: string;
  unit: string;
  original_price: string;
  discounted_price: string;
  expiry_date: string;
  status: Product["status"];
  created_at: string;
  business_name: string | null;
  store_email: string;
  store_is_blocked: boolean;
}

export interface AdminDonation {
  id: number;
  donor_id: number;
  donation_type: DonationType;
  name: string;
  category: string;
  quantity: string;
  unit: string;
  original_price: string;
  donation_price: string | null;
  expiry_date: string;
  status: DonationOffer["status"];
  created_at: string;
  business_name: string | null;
  donor_email: string;
  donor_role: Role;
}

// A row of GET /admin/orders: the order with both businesses.
export interface AdminOrder extends Omit<Order, "business_name" | "city"> {
  store_name: string | null;
  store_email: string;
  restaurant_name: string | null;
  restaurant_email: string;
}

// Credits (GET /credits/*). Months are YYYY-MM-01; prices are DECIMAL strings.
export interface Plan {
  id: number;
  name: string;
  credits_per_period: number;
  price: string;
}

export interface TopupPackage {
  id: number;
  credits: number;
  price: string;
}

export interface CreditSubscription {
  id: number;
  plan_id: number;
  plan_name: string;
  credits_per_period: number;
  period_month: string;
  auto_renew: boolean;
}

export type CreditRequestType = "SUBSCRIPTION" | "TOPUP";
// COMPANY_REVIEW: a branch's top-up waiting for its headquarters; COMPANY_REJECTED: the
// headquarters said no (with an optional company_note the branch sees).
export type CreditRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "EXPIRED"
  | "COMPANY_REVIEW"
  | "COMPANY_REJECTED";

// USER: the user's own; AUTO_RENEW: the renewal job; COMPANY: the headquarters for its branch;
// BRANCH: a branch asked its headquarters.
export type CreditRequestSource = "USER" | "AUTO_RENEW" | "COMPANY" | "BRANCH";

// A request as its user sees it (never with the admin's note).
export interface CreditRequest {
  id: number;
  user_id: number;
  request_type: CreditRequestType;
  plan_id: number | null;
  topup_package_id: number | null;
  period_month: string;
  auto_renew: boolean;
  status: CreditRequestStatus;
  source: CreditRequestSource;
  created_at: string;
  reviewed_at: string | null;
  // Who sent it: the user, the headquarters for its branch, null for the renewal job.
  requested_by: number | null;
  company_note: string | null;
  company_reviewed_at: string | null;
  plan_name: string | null;
  credits: number;
  price: string;
  // Lists of the headquarters (all branches).
  branch_name?: string;
}

export interface CreditSummary {
  periodStart: string;
  periodEnd: string;
  subscription: CreditSubscription | null;
  hasActiveSubscription: boolean;
  total: number;
  used: number;
  available: number;
  nextSubscription: CreditSubscription | null;
  // Open requests: pending at the admin or (for a branch) waiting for its headquarters.
  pendingRequests: CreditRequest[];
  // A branch: its company's headquarters chooses and pays its plan.
  managedByCompany: boolean;
  companyName: string | null;
}

// GET /company/credits: one row per branch for this month.
export interface CompanyBranchCredits {
  id: number;
  business_name: string;
  status: BranchStatus;
  plan_name: string | null;
  has_subscription: boolean;
  auto_renew: boolean | null;
  total: number;
  used: number;
  available: number;
  next_plan_name: string | null;
  next_auto_renew: boolean | null;
  open_requests: CreditRequest[];
}

export interface CompanyCredits {
  periodStart: string;
  periodEnd: string;
  totals: { total: number; used: number; available: number; branches: number; withPlan: number };
  branches: CompanyBranchCredits[];
}

// GET /company/dashboard: what waits for the headquarters, its totals and a row per branch.
export type CompanyDecision =
  | { type: "TOPUP_REVIEW"; branch_id: number; branch_name: string; request: CreditRequest }
  | { type: "NO_PLAN"; branch_id: number; branch_name: string }
  | { type: "RENEWAL"; branch_id: number; branch_name: string }
  | { type: "LOW_CREDITS"; branch_id: number; branch_name: string; used: number; total: number };

export interface CompanyDashboardBranch {
  id: number;
  name: string;
  city: string | null;
  status: BranchStatus;
  plan_name: string | null;
  has_subscription: boolean;
  next_plan_name: string | null;
  has_next_subscription: boolean;
  used: number;
  total: number;
  available: number;
  open_requests: CreditRequest[];
  active_products: number;
  pending_orders: number;
  orders_this_month: number;
  completed_this_month: number;
  saved_this_month: { kg: number; l: number; pieces: number };
  value_this_month: number;
}

export interface CompanyDashboard {
  company: { id: number; name: string };
  // The credit month (YYYY-MM-01), its last day and the next month; renewalWindow while next
  // month's plans are being renewed.
  periodStart: string;
  periodEnd: string;
  nextPeriodStart: string;
  renewalWindow: boolean;
  decisions: CompanyDecision[];
  totals: {
    branches: { active: number; all: number; deactivated: number };
    credits: { used: number; total: number };
    orders: { total: number; picked_up: number; pending: number };
    saved: { kg: number; l: number; pieces: number; value: number };
  };
  branches: CompanyDashboardBranch[];
}

export interface CreditHistory {
  year: number;
  months: { month: string; hasSubscription: boolean; total: number; used: number }[];
  categories: { category: string | null; used: number }[];
}

export interface AdminCreditUser {
  id: number;
  email: string;
  role: Role;
  business_name: string | null;
  is_blocked: boolean;
  // The company of a branch, null otherwise.
  company_name: string | null;
  pending_requests: number;
  plan_name: string | null;
  has_subscription: boolean;
  total: number;
  used: number;
  available: number;
}

export interface AdminCreditRequest extends CreditRequest {
  admin_note: string | null;
  user_email: string;
  user_business_name: string | null;
  user_role: Role;
  company_name: string | null;
  // Who sent it (null for the renewal job).
  requested_by_email: string | null;
  requested_by_role: Role | null;
  reviewed_by_email: string | null;
}

export interface CreditTransaction {
  id: number;
  period_month: string;
  amount: number;
  type:
    | "PLAN_GRANT"
    | "TOPUP_GRANT"
    | "ADMIN_ADJUSTMENT"
    | "PRODUCT_CHARGE"
    | "PRODUCT_REFUND";
  reason: string | null;
  category: string | null;
  related_entity_type: "product" | "credit_request" | null;
  related_entity_id: number | null;
  refunds_transaction_id: number | null;
  actor: "USER" | "ADMIN" | "SYSTEM";
  created_at: string;
  created_by_email: string | null;
}

// One entry of the fixed city list (GET /cities), with its centre (where the location map starts).
export interface City {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
}

// A point on the map: a business's pin or a city centre.
export interface GeoPoint {
  latitude: number;
  longitude: number;
}

// The restaurant's cart (GET /cart): lines of one store with the product's live state.
type UnavailableReason = "SOLD_OUT" | "EXPIRED" | "REMOVED" | "STORE_UNAVAILABLE";

export interface CartFlags {
  unavailable: boolean;
  unavailable_reason: UnavailableReason | null;
  // The free quantity is below the line's quantity.
  quantity_exceeds: boolean;
  // The current price against the one the restaurant saw (unit_price_seen).
  price_lowered: boolean;
  price_raised: boolean;
}

export interface CartLine {
  product_id: number;
  name: string;
  category: string;
  image_url: string | null;
  unit: string;
  expiry_date: string;
  original_price: string;
  // The current price.
  discounted_price: string;
  quantity: string;
  unit_price_seen: string;
  // "0" for an unavailable line.
  available_quantity: string;
  added_at: string;
  flags: CartFlags;
}

// A requested report (GET /reports/requests): QUEUED and RUNNING are still being generated.
export type ReportRequestStatus = "QUEUED" | "RUNNING" | "READY" | "FAILED" | "EXPIRED";

export interface ReportRequest {
  id: number;
  // A company report adds "branches" (the comparison of its branches).
  type: "sales" | "impact" | "branches";
  // A company report about one branch; null for all its branches (and for a store's or restaurant's).
  branch_id: number | null;
  branch_name: string | null;
  from: string;
  to: string;
  language: "bs" | "en";
  status: ReportRequestStatus;
  progress: number;
  estimated_seconds: number | null;
  row_count: number | null;
  // The download name, e.g. kupovine-2026-11-01-2026-11-30.csv.
  file_name: string;
  requested_at: string;
  finished_at: string | null;
  expires_at: string | null;
}

// The cart's store: the logo (a branch without one: its company's), address, the distance from the
// restaurant (km, null when unknown), the weekly pickup hours (pickup and scheduled delivery times)
// and whether it offers delivery.
export interface CartStore extends StorePause {
  id: number;
  business_name: string | null;
  logo_url: string | null;
  address: string | null;
  city: string | null;
  distance_km: number | null;
  pickup_schedule: Schedule | null;
  delivery_enabled: boolean;
}

export interface Cart {
  store: CartStore | null;
  items: CartLine[];
  // What would be sent now (available lines without a higher price, at most the free quantity).
  totals: { lines: number; total: string };
  pending_orders: number;
  max_pending_orders: number;
}
