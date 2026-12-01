import { isValidDateTime } from "./dates.js";
import { localDay, localWeekdayAndTime, type Schedule } from "./schedule.js";

// A pickup or a scheduled delivery chosen in the cart (docs/product.md): a local date-time today,
// later than now, within the store's pickup hours. A pickup must be before the closing time; a
// delivery may be at the closing time itself. No pickup hours: any time today. A day without hours
// (closed): no time fits.

export type TodayTimeCheck = "ok" | "invalid" | "past" | "outside";

// The wall-clock date and HH:MM of a local date-time text ("2026-12-01T17:30"); a zone suffix is
// ignored, as PostgreSQL's ::timestamp does.
const wallClock = (value: string) => ({ date: value.slice(0, 10), time: value.slice(11, 16) || "00:00" });

export const checkTodayTime = (
  value: unknown,
  schedule: Schedule | null | undefined,
  { closeIncluded, now = new Date() }: { closeIncluded: boolean; now?: Date },
): TodayTimeCheck => {
  if (!isValidDateTime(value)) return "invalid";
  const { date, time } = wallClock(value);
  const local = localWeekdayAndTime(now);
  if (date !== localDay(now)) return date < localDay(now) ? "past" : "outside";
  if (time <= local.time) return "past";
  if (!schedule) return "ok";
  const hours = schedule[local.day];
  if (!hours || time < hours.open) return "outside";
  return time < hours.close || (closeIncluded && time === hours.close) ? "ok" : "outside";
};
