import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

// The same check with the default `now` (the system clock), faked at instants in Europe/Sarajevo.
// Instants are UTC; the comments give the Sarajevo wall time (CET = UTC+1, CEST = UTC+2).
describe("checkTodayTime on the system clock", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const pickup = (value: unknown, schedule: Schedule | null = null) => checkTodayTime(value, schedule, { closeIncluded: false });
  const week = (hours: { open: string; close: string } | null, overrides: Partial<Schedule> = {}): Schedule => ({
    mon: hours,
    tue: hours,
    wed: hours,
    thu: hours,
    fri: hours,
    sat: hours,
    sun: hours,
    ...overrides,
  });

  it("in the morning, compares with the Sarajevo time, not UTC", () => {
    vi.setSystemTime(new Date("2026-12-01T09:00:00Z")); // Tue 10:00
    expect(pickup("2026-12-01T09:59")).toBe("past");
    expect(pickup("2026-12-01T10:00")).toBe("past");
    expect(pickup("2026-12-01T10:01")).toBe("ok");
  });

  it("at 23:59 nothing is left today: the last minute is past and 00:30 is tomorrow", () => {
    vi.setSystemTime(new Date("2026-12-01T22:59:00Z")); // Tue 23:59
    expect(pickup("2026-12-01T23:59")).toBe("past");
    expect(pickup("2026-12-02T00:30")).toBe("outside");
  });

  it("at 00:01 the Sarajevo day has changed while UTC is still on the old day", () => {
    vi.setSystemTime(new Date("2026-12-01T23:01:00Z")); // Wed 2 Dec 00:01
    expect(pickup("2026-12-01T23:59")).toBe("past");
    expect(pickup("2026-12-02T00:01")).toBe("past");
    expect(pickup("2026-12-02T00:30")).toBe("ok");
    // The weekday is Sarajevo's Wednesday (UTC says Tuesday).
    expect(pickup("2026-12-02T09:00", week({ open: "08:00", close: "20:00" }, { tue: null }))).toBe("ok");
    expect(pickup("2026-12-02T09:00", week(null, { tue: { open: "08:00", close: "20:00" } }))).toBe("outside");
  });

  it("on a weekend uses that day's hours", () => {
    const weekdays = week({ open: "08:00", close: "20:00" }, { sat: null, sun: { open: "10:00", close: "14:00" } });
    vi.setSystemTime(new Date("2026-12-05T09:00:00Z")); // Sat 10:00, closed on Saturdays
    expect(pickup("2026-12-05T12:00", weekdays)).toBe("outside");
    vi.setSystemTime(new Date("2026-12-06T09:00:00Z")); // Sun 10:00
    expect(pickup("2026-12-06T12:00", weekdays)).toBe("ok");
    expect(pickup("2026-12-06T14:00", weekdays)).toBe("outside");
  });

  it("on the spring DST Sunday (02:00 -> 03:00) reads the new summer time", () => {
    vi.setSystemTime(new Date("2027-03-28T00:59:00Z")); // Sun 01:59 CET, the last minute before the switch
    expect(pickup("2027-03-28T03:30")).toBe("ok");
    vi.setSystemTime(new Date("2027-03-28T01:30:00Z")); // Sun 03:30 CEST, 31 minutes later
    expect(pickup("2027-03-28T03:00")).toBe("past");
    expect(pickup("2027-03-28T03:45")).toBe("ok");
    vi.setSystemTime(new Date("2027-03-28T21:59:00Z")); // Sun 23:59 CEST
    expect(pickup("2027-03-28T23:59")).toBe("past");
  });

  it("on the autumn DST Sunday (03:00 -> 02:00) reads both 02:30s as 02:30", () => {
    vi.setSystemTime(new Date("2026-10-25T00:30:00Z")); // Sun 02:30 CEST, before the switch
    expect(pickup("2026-10-25T02:15")).toBe("past");
    expect(pickup("2026-10-25T02:45")).toBe("ok");
    vi.setSystemTime(new Date("2026-10-25T01:30:00Z")); // Sun 02:30 CET, an hour later
    expect(pickup("2026-10-25T02:15")).toBe("past");
    expect(pickup("2026-10-25T02:45")).toBe("ok");
    vi.setSystemTime(new Date("2026-10-25T22:59:00Z")); // Sun 23:59 CET
    expect(pickup("2026-10-25T23:59")).toBe("past");
    expect(pickup("2026-10-26T00:30")).toBe("outside");
  });
});
