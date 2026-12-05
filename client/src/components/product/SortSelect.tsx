interface SortOption<T extends string = string> {
  value: T;
  // i18n key of the label.
  label: string;
}

// The `GET /products` sorts on a store's profile (one store, so no distance). Prices are per
// unit, as the cards show.
const STORE_PROFILE_SORT_OPTIONS = [
  { value: "newest", label: "filters.sortNewest" },
  { value: "expiry", label: "filters.sortExpiry" },
  { value: "price_asc", label: "filters.sortPriceAsc" },
  { value: "price_desc", label: "filters.sortPriceDesc" },
  { value: "discount_desc", label: "filters.sortDiscountDesc" },
  { value: "discount_asc", label: "filters.sortDiscountAsc" },
] as const satisfies readonly SortOption[];

// The marketplace: the store profile's sorts (Newest, the default, first) plus nearest store first.
export const MARKETPLACE_SORT_OPTIONS = [
  STORE_PROFILE_SORT_OPTIONS[0],
  { value: "distance", label: "filters.sortNearest" },
  ...STORE_PROFILE_SORT_OPTIONS.slice(1),
] as const satisfies readonly SortOption[];

export type MarketplaceSort = (typeof MARKETPLACE_SORT_OPTIONS)[number]["value"];

// The `GET /orders/mine` sorts offered on the restaurant's Active orders.
export const MY_ORDERS_SORT_OPTIONS = [
  { value: "newest", label: "filters.sortNewest" },
  { value: "status", label: "orders.sortPendingFirst" },
  { value: "pickup", label: "orders.sortPickupSoonest" },
] as const satisfies readonly SortOption[];

export type MyOrdersSort = (typeof MY_ORDERS_SORT_OPTIONS)[number]["value"];
