import { describe, expect, it } from "vitest";
import { checkTodayTime } from "../src/utils/todayTime.js";
import type { Schedule } from "../src/utils/schedule.js";

// Tuesday 1 December 2026, 14:10 in Sarajevo (13:10 UTC).
const NOW = new Date("2026-12-01T13:10:00Z");
const hours = (tuesday: { open: string; close: string } | null): Schedule => ({
  mon: { open: "08:00", close: "20:00" },
  tue: tuesday,
  wed: null,
  thu: null,
  fri: null,
  sat: null,
  sun: null,
});

describe("checkTodayTime", () => {
  const pickup = (value: unknown, schedule: Schedule | null) => checkTodayTime(value, schedule, { closeIncluded: false, now: NOW });
  const delivery = (value: unknown, schedule: Schedule | null) => checkTodayTime(value, schedule, { closeIncluded: true, now: NOW });

  it("takes a time later today, any time without pickup hours", () => {
    expect(pickup("2026-12-01T14:30", null)).toBe("ok");
    expect(pickup("2026-12-01T23:59", null)).toBe("ok");
    expect(pickup("2026-12-01T14:30:00", null)).toBe("ok");
  });

  it("refuses an invalid value, a time that has passed and another day", () => {
    expect(pickup("soon", null)).toBe("invalid");
    expect(pickup(undefined, null)).toBe("invalid");
    expect(pickup("2026-12-01T14:10", null)).toBe("past");
    expect(pickup("2026-12-01T09:00", null)).toBe("past");
    expect(pickup("2026-11-30T18:00", null)).toBe("past");
    expect(pickup("2026-12-02T10:00", null)).toBe("outside");
  });

  it("keeps a pickup within the hours, before the closing time; a delivery may be at the closing time", () => {
    const schedule = hours({ open: "15:00", close: "20:00" });
    expect(pickup("2026-12-01T14:30", schedule)).toBe("outside");
    expect(pickup("2026-12-01T15:00", schedule)).toBe("ok");
    expect(pickup("2026-12-01T19:30", schedule)).toBe("ok");
    expect(pickup("2026-12-01T20:00", schedule)).toBe("outside");
    expect(delivery("2026-12-01T20:00", schedule)).toBe("ok");
    expect(delivery("2026-12-01T20:30", schedule)).toBe("outside");
  });

  it("refuses every time on a closed day", () => {
    expect(pickup("2026-12-01T15:00", hours(null))).toBe("outside");
    expect(delivery("2026-12-01T15:00", hours(null))).toBe("outside");
  });
});
