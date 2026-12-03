import type { TFunction } from "i18next";
import type { OrderItem, PackingOrder } from "../types/index.js";
import { isDropped } from "./orders.js";

// Priprema (design/preparation/): helpers for the store's preparation of today's accepted orders.

// The lines the store prepares: the accepted ones (rejected and cancelled lines are left out).
export const preparedLines = (order: Pick<PackingOrder, "items">): OrderItem[] =>
  order.items.filter((item) => !isDropped(item));

// The time box turns orange this many minutes before the ready time (and stays orange after it).
export const URGENT_MINUTES = 15;

export type ReadyTone = "ready" | "urgent" | "normal";

// The queue's time box: green once marked ready, orange from 15 minutes before the ready time.
export const readyTone = (order: Pick<PackingOrder, "prepared_at" | "ready_time">, now: number): ReadyTone => {
  if (order.prepared_at) return "ready";
  return new Date(order.ready_time).getTime() - now <= URGENT_MINUTES * 60_000 ? "urgent" : "normal";
};

// "za 3 h 47 min", "za 12 min", or that the time passed.
export const timeLeftText = (readyTime: string, now: number, t: TFunction) => {
  const minutes = Math.ceil((new Date(readyTime).getTime() - now) / 60_000);
  if (minutes <= 0) return t("packing.timePassed");
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return t("packing.inMinutes", { minutes: rest });
  return rest === 0 ? t("packing.inHours", { hours }) : t("packing.inHoursMinutes", { hours, minutes: rest });
};

// "četvrtak, 03.12.2026." (the page's subtitle, the printed list).
export const weekdayDate = (date: Date, t: TFunction) => {
  const weekdays = t("dashboard.weekdays", { returnObjects: true }) as string[];
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${weekdays[date.getDay()]}, ${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}.`;
};

// The item checkboxes are the store's own working notes: kept in this browser only
// (localStorage), one key per order holding the ids of its checked items. Only "Spremno" is saved
// on the server.
const STORAGE_PREFIX = "jv.preparation.";

const storageKey = (orderId: number) => `${STORAGE_PREFIX}${orderId}`;

export const readChecked = (orderId: number): number[] => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey(orderId)) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is number => typeof id === "number") : [];
  } catch {
    return [];
  }
};

export const writeChecked = (orderId: number, itemIds: number[]) => {
  try {
    if (itemIds.length === 0) localStorage.removeItem(storageKey(orderId));
    else localStorage.setItem(storageKey(orderId), JSON.stringify(itemIds));
  } catch {
    // Storage full or blocked: the checks then last only while the page is open.
  }
};

// Forgets the checks of orders no longer in Priprema (handed over, cancelled, another day).
export const pruneChecked = (orderIds: number[]) => {
  try {
    const keep = new Set(orderIds.map(storageKey));
    const stale: string[] = [];
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (key?.startsWith(STORAGE_PREFIX) && !keep.has(key)) stale.push(key);
    }
    stale.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Nothing stored then.
  }
};

// ?order=CODE (with or without "#", any case) as the stored code, or null.
export const orderCodeParam = (value: string | null) => {
  const code = (value ?? "").replace(/^#/, "").trim().toUpperCase();
  return code === "" ? null : code;
};
