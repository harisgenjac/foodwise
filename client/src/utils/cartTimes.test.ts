import { todayAt, todayPickupHours, todaySlots } from "./cartTimes.js";
import { WEEKDAYS, type Schedule } from "./schedule.js";
import { freezeClock } from "../test/clock.js";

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

// The page's own clock (no `now` passed), at reference instants in Europe/Sarajevo.
describe("cart times at reference times", () => {
  const weekdaysOnly = Object.fromEntries(
    WEEKDAYS.map((day) => [day, day === "sat" || day === "sun" ? null : { open: "08:00", close: "20:00" }]),
  ) as Schedule;
  const pickupSlots = (schedule: Schedule | null) => todaySlots(schedule, { closeIncluded: false });

  it("at 10:00 runs from 10:30 to the last slot before closing", () => {
    freezeClock(new Date(2026, 10, 18, 10, 0)); // Wednesday
    const slots = pickupSlots(weekdaysOnly);
    expect(slots[0]).toBe("10:30");
    expect(slots.at(-1)).toBe("19:30");
    expect(slots).toHaveLength(19);
    expect(todayAt("10:30")).toBe("2026-11-18T10:30");
  });

  it("has no slot left at 23:59, not even without weekly hours (tomorrow is not offered)", () => {
    freezeClock(new Date(2026, 10, 18, 23, 59));
    expect(pickupSlots(weekdaysOnly)).toEqual([]);
    expect(todaySlots(null, { closeIncluded: true })).toEqual([]);
  });

  it("at 00:01 starts at 00:30 without weekly hours and at the opening with them, on the new day", () => {
    freezeClock(new Date(2026, 10, 19, 0, 1)); // Thursday
    expect(todaySlots(null, { closeIncluded: true })[0]).toBe("00:30");
    expect(pickupSlots(weekdaysOnly)[0]).toBe("08:00");
    expect(todayAt("08:00")).toBe("2026-11-19T08:00");
  });

  it("writes the new month's date after midnight at a month end", () => {
    freezeClock(new Date(2026, 11, 1, 0, 5)); // Tuesday 1 December
    expect(todayAt("09:00")).toBe("2026-12-01T09:00");
  });

  it("has no slots on a closed weekend day", () => {
    freezeClock(new Date(2026, 10, 21, 10, 0)); // Saturday
    expect(todayPickupHours(weekdaysOnly)).toBeNull();
    expect(pickupSlots(weekdaysOnly)).toEqual([]);
  });

  it("lists slots by the local clock on the DST Sundays", () => {
    // 28 March 2027 at 01:45 CET: the clock skips 02:00-02:59, yet the slots still list 02:00 and
    // 02:30 (current behaviour; no pickup hours cover that hour in practice).
    freezeClock(new Date("2027-03-28T01:45:00+01:00"));
    expect(todaySlots(null, { closeIncluded: true }).slice(0, 4)).toEqual(["02:00", "02:30", "03:00", "03:30"]);
    // 25 October 2026 at 02:10 CET (the second 02:10 of the night).
    freezeClock(new Date("2026-10-25T02:10:00+01:00"));
    expect(todaySlots(null, { closeIncluded: true })[0]).toBe("02:30");
    expect(todayAt("02:30")).toBe("2026-10-25T02:30");
  });
});
