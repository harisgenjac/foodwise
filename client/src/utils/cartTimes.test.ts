import { todayAt, todayPickupHours, todaySlots } from "./cartTimes.js";
import { WEEKDAYS, type Schedule } from "./schedule.js";

// Tuesday 1 December 2026, 14:10 local time.
const NOW = new Date(2026, 11, 1, 14, 10);
const withToday = (hours: { open: string; close: string } | null): Schedule =>
  Object.fromEntries(WEEKDAYS.map((day) => [day, day === "tue" ? hours : { open: "08:00", close: "20:00" }])) as Schedule;

describe("cart times", () => {
  it("lists the pickup slots from the next one after now to before the closing time", () => {
    expect(todaySlots(withToday({ open: "08:00", close: "17:00" }), { closeIncluded: false, now: NOW })).toEqual([
      "14:30",
      "15:00",
      "15:30",
      "16:00",
      "16:30",
    ]);
  });

  it("starts at the opening time when the store opens later today", () => {
    expect(todaySlots(withToday({ open: "15:00", close: "16:30" }), { closeIncluded: false, now: NOW })).toEqual(["15:00", "15:30", "16:00"]);
    // An opening time off the half hour starts at the next slot.
    expect(todaySlots(withToday({ open: "15:10", close: "16:00" }), { closeIncluded: false, now: NOW })).toEqual(["15:30"]);
  });

  it("lets a delivery be at the closing time", () => {
    expect(todaySlots(withToday({ open: "08:00", close: "15:30" }), { closeIncluded: true, now: NOW })).toEqual(["14:30", "15:00", "15:30"]);
  });

  it("has no slots on a closed day or once the hours are over", () => {
    expect(todaySlots(withToday(null), { closeIncluded: false, now: NOW })).toEqual([]);
    expect(todaySlots(withToday({ open: "08:00", close: "14:30" }), { closeIncluded: false, now: NOW })).toEqual([]);
    expect(todayPickupHours(withToday(null), NOW)).toBeNull();
  });

  it("takes the whole day without weekly hours, up to 23:30", () => {
    const slots = todaySlots(null, { closeIncluded: true, now: new Date(2026, 11, 1, 22, 30) });
    expect(slots).toEqual(["23:00", "23:30"]);
  });

  it("writes a slot as today's local date and time", () => {
    expect(todayAt("17:30", NOW)).toBe("2026-12-01T17:30");
  });
});
