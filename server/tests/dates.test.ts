import { todayInAppTimezone } from "../src/utils/dates.js";
import { futureDate, laterToday } from "./helpers.js";

// Today in APP_TIMEZONE (Europe/Sarajevo) on the system clock, faked at instants given in UTC with
// the Sarajevo wall time in the comments (CET = UTC+1, CEST = UTC+2).
describe("todayInAppTimezone and the test date helpers", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("the tests run in the business time zone (vitest.config.ts sets TZ)", () => {
    vi.useRealTimers();
    expect(process.env.TZ).toBe("Europe/Sarajevo");
    expect(new Date("2026-07-01T12:00:00Z").getHours()).toBe(14);
    expect(new Date("2026-12-01T12:00:00Z").getHours()).toBe(13);
  });

  it.each([
    ["Tue 10:00", "2026-12-01T09:00:00Z", "2026-12-01"],
    ["Tue 23:59", "2026-12-01T22:59:00Z", "2026-12-01"],
    ["Wed 00:01 (UTC still Tuesday)", "2026-12-01T23:01:00Z", "2026-12-02"],
    ["Sat 10:00", "2026-12-05T09:00:00Z", "2026-12-05"],
    ["Mon 00:01 (UTC still Sunday)", "2026-12-06T23:01:00Z", "2026-12-07"],
    // Spring DST Sunday, 02:00 CET -> 03:00 CEST.
    ["Sun 28 Mar 2027 01:59 CET", "2027-03-28T00:59:00Z", "2027-03-28"],
    ["Sun 28 Mar 2027 23:59 CEST", "2027-03-28T21:59:00Z", "2027-03-28"],
    ["Mon 29 Mar 2027 00:01 CEST", "2027-03-28T22:01:00Z", "2027-03-29"],
    // Autumn DST Sunday, 03:00 CEST -> 02:00 CET.
    ["Sun 25 Oct 2026 00:01 CEST", "2026-10-24T22:01:00Z", "2026-10-25"],
    ["Sun 25 Oct 2026 23:59 CET", "2026-10-25T22:59:00Z", "2026-10-25"],
    ["Mon 26 Oct 2026 00:01 CET", "2026-10-25T23:01:00Z", "2026-10-26"],
  ])("%s is %s", (_, instant, today) => {
    vi.setSystemTime(new Date(instant));
    expect(todayInAppTimezone()).toBe(today);
    expect(todayInAppTimezone(new Date(instant))).toBe(today);
    expect(futureDate(0)).toBe(today);
    expect(laterToday()).toBe(`${today}T23:59`);
  });

  it("futureDate counts calendar days in Sarajevo, also over a month, a year and a DST change", () => {
    vi.setSystemTime(new Date("2026-12-01T23:01:00Z")); // Wed 2 Dec 00:01
    expect(futureDate(1)).toBe("2026-12-03");
    expect(futureDate(-1)).toBe("2026-12-01");
    expect(futureDate(30)).toBe("2027-01-01");
    expect(futureDate()).toBe("2027-01-01");
    vi.setSystemTime(new Date("2027-03-27T23:30:00Z")); // Sun 28 Mar 00:30 CET, a 23-hour day
    expect(futureDate(1)).toBe("2027-03-29");
    expect(futureDate(-1)).toBe("2027-03-27");
    vi.setSystemTime(new Date("2026-10-25T22:30:00Z")); // Sun 25 Oct 23:30 CET, a 25-hour day
    expect(futureDate(1)).toBe("2026-10-26");
    expect(futureDate(-1)).toBe("2026-10-24");
  });
});
