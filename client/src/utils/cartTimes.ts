import { todayWeekday, type DayHours, type Schedule } from "./schedule.js";
import { toDateInput } from "./expiry.js";

// The cart's times (docs/product.md): a pickup and a scheduled delivery are only for today, chosen
// from slots 30 minutes apart (on the hour and the half hour), from the next slot after now to the
// end of the store's pickup hours today. A pickup must be before the closing time; a delivery may
// be at the closing time itself. Without weekly pickup hours the whole day counts; a closed day has
// no slots. The browser's local time, like the store's open state (the app's users are in Bosnia;
// the server checks the same rules in APP_TIMEZONE).

export const SLOT_MINUTES = 30;
const DAY_MINUTES = 24 * 60;

const minutesOf = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
};

const timeOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

// Today's pickup hours: the schedule's day, the whole day without weekly hours, null when closed.
export function todayPickupHours(schedule: Schedule | null | undefined, now: Date = new Date()): NonNullable<DayHours> | null {
  if (!schedule) return { open: "00:00", close: "24:00" };
  return schedule[todayWeekday(now)] ?? null;
}

// The slots left today ("17:30"), in order.
export function todaySlots(
  schedule: Schedule | null | undefined,
  { closeIncluded, now = new Date() }: { closeIncluded: boolean; now?: Date },
): string[] {
  const hours = todayPickupHours(schedule, now);
  if (!hours) return [];
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const afterNow = (Math.floor(nowMinutes / SLOT_MINUTES) + 1) * SLOT_MINUTES;
  const fromOpen = Math.ceil(minutesOf(hours.open) / SLOT_MINUTES) * SLOT_MINUTES;
  const close = minutesOf(hours.close);
  const slots: string[] = [];
  for (let minutes = Math.max(afterNow, fromOpen); minutes < DAY_MINUTES; minutes += SLOT_MINUTES) {
    if (minutes > close || (!closeIncluded && minutes === close)) break;
    // Skip a time the clock jumps over today (02:00–02:59 on the spring DST night).
    if (new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, minutes).getHours() !== Math.floor(minutes / 60)) continue;
    slots.push(timeOf(minutes));
  }
  return slots;
}

// A slot today as the server takes it: local date and time without a zone ("2026-12-01T17:30").
export const todayAt = (time: string, now: Date = new Date()) => `${toDateInput(now)}T${time}`;
