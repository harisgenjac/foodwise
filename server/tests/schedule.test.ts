import { isOpenAt, localWeekdayAndTime, openStateAt, parseSchedule, WEEKDAYS, type Schedule } from "../src/utils/schedule.js";

const week = (hours: Schedule["mon"]) => Object.fromEntries(WEEKDAYS.map((day) => [day, hours])) as Schedule;

// Wednesday 2030-01-16 in Sarajevo (UTC+1 in winter).
const at = (time: string) => new Date(`2030-01-16T${time}:00+01:00`);

describe("weekly hours", () => {
  it("reads the weekday and time in the business time zone", () => {
    expect(localWeekdayAndTime(at("23:30"))).toEqual({ day: "wed", time: "23:30" });
    expect(localWeekdayAndTime(new Date("2030-01-16T23:30:00Z"))).toEqual({ day: "thu", time: "00:30" });
  });

  it("is open from the opening time until just before closing", () => {
    const schedule = week({ open: "08:00", close: "20:00" });
    expect(isOpenAt(schedule, at("07:59"))).toBe(false);
    expect(isOpenAt(schedule, at("08:00"))).toBe(true);
    expect(isOpenAt(schedule, at("19:59"))).toBe(true);
    expect(isOpenAt(schedule, at("20:00"))).toBe(false);
  });

  it("is closed on a closed day, open until midnight with 24:00, and unknown without hours", () => {
    expect(isOpenAt({ ...week({ open: "08:00", close: "20:00" }), wed: null }, at("12:00"))).toBe(false);
    expect(isOpenAt(week({ open: "00:00", close: "24:00" }), at("23:59"))).toBe(true);
    expect(isOpenAt(null, at("12:00"))).toBeNull();
  });

  it("gives the open state: until when today, or when it opens next", () => {
    const weekdays = { ...week({ open: "08:00", close: "20:00" }), sat: null, sun: null };
    expect(openStateAt(weekdays, at("12:00"))).toEqual({ open_now: true, closes_at: "20:00", opens_at: null, opens_on: null });
    expect(openStateAt(weekdays, at("07:00"))).toEqual({ open_now: false, closes_at: null, opens_at: "08:00", opens_on: "today" });
    expect(openStateAt(weekdays, at("21:00"))).toEqual({ open_now: false, closes_at: null, opens_at: "08:00", opens_on: "tomorrow" });
    // Wednesday evening, open again only on Monday.
    expect(openStateAt({ ...week(null), mon: { open: "09:00", close: "17:00" } }, at("21:00"))).toMatchObject({
      open_now: false,
      opens_at: "09:00",
      opens_on: "mon",
    });
    expect(openStateAt(week(null), at("12:00"))).toEqual({ open_now: false, closes_at: null, opens_at: null, opens_on: null });
    expect(openStateAt(null, at("12:00"))).toEqual({ open_now: null, closes_at: null, opens_at: null, opens_on: null });
  });

  it("parses a schedule: not sent, null, valid, invalid", () => {
    expect(parseSchedule(undefined)).toBeUndefined();
    expect(parseSchedule(null)).toEqual({ value: null });
    expect(parseSchedule(week({ open: "06:30", close: "24:00" }))).toEqual({ value: week({ open: "06:30", close: "24:00" }) });
    expect(parseSchedule("08-20")).toEqual({ invalid: true });
  });
});

// The default `now` (the system clock), faked at instants given in UTC with the Sarajevo wall time
// in the comments (CET = UTC+1, CEST = UTC+2). 2026-12-05 is a Saturday.
describe("weekly hours on the system clock", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const weekdays = { ...week({ open: "08:00", close: "20:00" }), sat: null, sun: null };
  const now = () => localWeekdayAndTime(new Date());

  it("in the morning", () => {
    vi.setSystemTime(new Date("2026-12-01T09:00:00Z")); // Tue 10:00
    expect(now()).toEqual({ day: "tue", time: "10:00" });
    expect(isOpenAt(weekdays)).toBe(true);
    expect(openStateAt(weekdays)).toMatchObject({ open_now: true, closes_at: "20:00" });
  });

  it("at 23:59 and at 00:01, when UTC is still on the old day", () => {
    vi.setSystemTime(new Date("2026-12-01T22:59:00Z")); // Tue 23:59
    expect(now()).toEqual({ day: "tue", time: "23:59" });
    expect(isOpenAt(week({ open: "00:00", close: "24:00" }))).toBe(true);
    expect(openStateAt(weekdays)).toMatchObject({ open_now: false, opens_at: "08:00", opens_on: "tomorrow" });
    vi.setSystemTime(new Date("2026-12-01T23:01:00Z")); // Wed 00:01
    expect(now()).toEqual({ day: "wed", time: "00:01" });
    expect(openStateAt(weekdays)).toMatchObject({ open_now: false, opens_at: "08:00", opens_on: "today" });
  });

  it("on a weekend: closed on Saturday and Sunday, open again on Monday", () => {
    vi.setSystemTime(new Date("2026-12-05T09:00:00Z")); // Sat 10:00
    expect(now()).toEqual({ day: "sat", time: "10:00" });
    expect(isOpenAt(weekdays)).toBe(false);
    expect(openStateAt(weekdays)).toMatchObject({ open_now: false, opens_at: "08:00", opens_on: "mon" });
    vi.setSystemTime(new Date("2026-12-06T22:59:00Z")); // Sun 23:59
    expect(openStateAt(weekdays)).toMatchObject({ open_now: false, opens_at: "08:00", opens_on: "tomorrow" });
    vi.setSystemTime(new Date("2026-12-06T23:01:00Z")); // Mon 00:01 (UTC still Sunday)
    expect(now()).toEqual({ day: "mon", time: "00:01" });
    expect(openStateAt(weekdays)).toMatchObject({ open_now: false, opens_at: "08:00", opens_on: "today" });
  });

  it("on the spring DST Sunday (02:00 -> 03:00) the clock jumps over the missing hour", () => {
    const night = week({ open: "02:00", close: "04:00" });
    vi.setSystemTime(new Date("2027-03-28T00:59:00Z")); // Sun 01:59 CET
    expect(now()).toEqual({ day: "sun", time: "01:59" });
    expect(isOpenAt(night)).toBe(false);
    vi.setSystemTime(new Date("2027-03-28T01:00:00Z")); // Sun 03:00 CEST, one minute later
    expect(now()).toEqual({ day: "sun", time: "03:00" });
    expect(isOpenAt(night)).toBe(true);
    vi.setSystemTime(new Date("2027-03-28T22:01:00Z")); // Mon 00:01 CEST
    expect(now()).toEqual({ day: "mon", time: "00:01" });
  });

  it("on the autumn DST Sunday (03:00 -> 02:00) 02:30 comes twice", () => {
    const night = week({ open: "02:00", close: "03:00" });
    vi.setSystemTime(new Date("2026-10-25T00:30:00Z")); // Sun 02:30 CEST
    expect(now()).toEqual({ day: "sun", time: "02:30" });
    expect(isOpenAt(night)).toBe(true);
    vi.setSystemTime(new Date("2026-10-25T01:30:00Z")); // Sun 02:30 CET
    expect(now()).toEqual({ day: "sun", time: "02:30" });
    expect(isOpenAt(night)).toBe(true);
    vi.setSystemTime(new Date("2026-10-25T23:01:00Z")); // Mon 00:01 CET
    expect(now()).toEqual({ day: "mon", time: "00:01" });
  });
});
