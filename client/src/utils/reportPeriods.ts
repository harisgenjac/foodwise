import { formatDisplayDate, toDateInput } from "./expiry.js";

export type Preset = "thisMonth" | "lastMonth" | "last3Months" | "thisYear" | "custom";

export const PRESETS: Exclude<Preset, "custom">[] = ["thisMonth", "lastMonth", "last3Months", "thisYear"];

// Local YYYY-MM-DD periods for the reports page. They end today, except last month,
// which is the whole previous calendar month.
export function presetPeriod(preset: Exclude<Preset, "custom">, today = new Date()) {
  const year = today.getFullYear();
  const month = today.getMonth();
  switch (preset) {
    case "thisMonth":
      return { from: toDateInput(new Date(year, month, 1)), to: toDateInput(today) };
    case "lastMonth":
      return { from: toDateInput(new Date(year, month - 1, 1)), to: toDateInput(new Date(year, month, 0)) };
    case "last3Months":
      return { from: toDateInput(new Date(year, month - 2, 1)), to: toDateInput(today) };
    case "thisYear":
      return { from: toDateInput(new Date(year, 0, 1)), to: toDateInput(today) };
  }
}

// The longest period a report may cover, both days included (the server's MAX_PERIOD_DAYS).
export const MAX_PERIOD_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

// Both dates set, `to` not before `from`, and at most MAX_PERIOD_DAYS long (the server's rule).
export function isValidPeriod({ from, to }: { from: string; to: string }) {
  if (!from || !to || from > to) return false;
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
  return days <= MAX_PERIOD_DAYS;
}

// A period as "01.11. – 30.11.2026.", or with both years when they differ ("01.12.2025. – 31.01.2026.").
export function formatPeriod(from: string, to: string) {
  const end = formatDisplayDate(to);
  const start = formatDisplayDate(from);
  return from.slice(0, 4) === to.slice(0, 4) ? `${start.slice(0, 6)} – ${end}` : `${start} – ${end}`;
}
