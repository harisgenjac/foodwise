import { creditDay, creditMonth, monthEnd, nextMonth } from "../src/utils/creditTime.js";
import { isRefundEligible } from "../src/services/creditService.js";
import { isRenewalWindow } from "../src/jobs/creditRenewals.js";

// The credit day and month change at 00:00 Europe/Sarajevo (APP_TIMEZONE), like the business days.
// Times below are Sarajevo wall-clock times with their UTC offset (CET = +01:00, CEST = +02:00).
describe("credit day boundary (Europe/Sarajevo)", () => {
  it.each([
    ["winter (CET)", "2026-01-14T23:59:00+01:00", "2026-01-15T00:01:00+01:00", "2026-01-14", "2026-01-15"],
    ["summer (CEST)", "2026-07-14T23:59:00+02:00", "2026-07-15T00:01:00+02:00", "2026-07-14", "2026-07-15"],
    // Europe switches to summer time on 2027-03-28 at 02:00 CET, after these instants.
    ["the night of the spring switch", "2027-03-27T23:59:00+01:00", "2027-03-28T00:01:00+01:00", "2027-03-27", "2027-03-28"],
    ["the first night after the spring switch", "2027-03-28T23:59:00+02:00", "2027-03-29T00:01:00+02:00", "2027-03-28", "2027-03-29"],
    // And back to winter time on 2026-10-25 at 03:00 CEST.
    ["the night of the autumn switch", "2026-10-24T23:59:00+02:00", "2026-10-25T00:01:00+02:00", "2026-10-24", "2026-10-25"],
    ["the first night after the autumn switch", "2026-10-25T23:59:00+01:00", "2026-10-26T00:01:00+01:00", "2026-10-25", "2026-10-26"],
  ])("%s: 23:59 Sarajevo is still the old day, 00:01 the new one", (_, before, after, oldDay, newDay) => {
    expect(creditDay(new Date(before))).toBe(oldDay);
    expect(creditDay(new Date(after))).toBe(newDay);
  });

  it.each([
    ["winter", "2026-01-14T10:00:00+01:00", "2026-01-14T23:59:00+01:00", "2026-01-15T00:01:00+01:00"],
    ["summer", "2026-07-14T10:00:00+02:00", "2026-07-14T23:59:00+02:00", "2026-07-15T00:01:00+02:00"],
    ["spring switch", "2027-03-28T01:00:00+01:00", "2027-03-28T23:59:00+02:00", "2027-03-29T00:01:00+02:00"],
    ["autumn switch", "2026-10-25T01:00:00+02:00", "2026-10-25T23:59:00+01:00", "2026-10-26T00:01:00+01:00"],
  ])("same-day refund (%s): allowed at 23:59 Sarajevo, not at 00:01", (_, chargedAt, before, after) => {
    expect(isRefundEligible(new Date(chargedAt), new Date(before))).toBe(true);
    expect(isRefundEligible(new Date(chargedAt), new Date(after))).toBe(false);
  });

  it("starts the credit month at 00:00 Sarajevo on the 1st", () => {
    // 31 December 23:59, 1 January 00:01 and 00:59 (still 31 December in UTC and London).
    expect(creditMonth(new Date("2026-12-31T23:59:00+01:00"))).toBe("2026-12-01");
    expect(creditMonth(new Date("2027-01-01T00:01:00+01:00"))).toBe("2027-01-01");
    expect(creditMonth(new Date("2027-01-01T00:59:00+01:00"))).toBe("2027-01-01");
    // Summer time.
    expect(creditMonth(new Date("2026-07-31T23:59:00+02:00"))).toBe("2026-07-01");
    expect(creditMonth(new Date("2026-08-01T00:01:00+02:00"))).toBe("2026-08-01");
  });

  it("changes the month at 00:00 Sarajevo on the months of the DST switches", () => {
    // March 2027 ends in summer time (the switch was on the 28th).
    expect(creditMonth(new Date("2027-03-31T23:59:00+02:00"))).toBe("2027-03-01");
    expect(creditMonth(new Date("2027-04-01T00:01:00+02:00"))).toBe("2027-04-01");
    expect(creditMonth(new Date("2027-04-01T00:59:00+02:00"))).toBe("2027-04-01");
    // October 2026 ends in winter time (the switch was on the 25th).
    expect(creditMonth(new Date("2026-10-31T23:59:00+01:00"))).toBe("2026-10-01");
    expect(creditMonth(new Date("2026-11-01T00:01:00+01:00"))).toBe("2026-11-01");
    expect(creditMonth(new Date("2026-11-01T00:59:00+01:00"))).toBe("2026-11-01");
  });

  it("computes the next month and the last day of a month", () => {
    expect(nextMonth("2026-12-01")).toBe("2027-01-01");
    expect(nextMonth("2026-01-01")).toBe("2026-02-01");
    expect(monthEnd("2028-02-01")).toBe("2028-02-29");
    expect(monthEnd("2026-02-01")).toBe("2026-02-28");
    expect(monthEnd("2026-12-01")).toBe("2026-12-31");
  });
});

// The renewal requests are made in the last 2 credit days of a month (RENEWAL_DAYS_BEFORE).
describe("renewal window", () => {
  it.each([
    // December 2026 has 31 days: the window is the 30th and the 31st.
    ["29 Dec 23:59", "2026-12-29T23:59:00+01:00", false],
    ["30 Dec 00:01", "2026-12-30T00:01:00+01:00", true],
    ["31 Dec 23:59", "2026-12-31T23:59:00+01:00", true],
    // The new month has started: its own window is weeks away.
    ["1 Jan 00:01", "2027-01-01T00:01:00+01:00", false],
    ["1 Jan 00:59", "2027-01-01T00:59:00+01:00", false],
    // March 2027 (the spring switch on the 28th): the window is the 30th and 31st, in summer time.
    ["29 Mar 23:59 CEST", "2027-03-29T23:59:00+02:00", false],
    ["30 Mar 00:01 CEST", "2027-03-30T00:01:00+02:00", true],
    ["1 Apr 00:01 CEST", "2027-04-01T00:01:00+02:00", false],
    // October 2026 (the autumn switch on the 25th): the 30th and 31st, in winter time.
    ["29 Oct 23:59 CET", "2026-10-29T23:59:00+01:00", false],
    ["30 Oct 00:01 CET", "2026-10-30T00:01:00+01:00", true],
    ["1 Nov 00:01 CET", "2026-11-01T00:01:00+01:00", false],
  ])("%s", (_, instant, inWindow) => {
    expect(isRenewalWindow(new Date(instant))).toBe(inWindow);
  });
});

// The credit day and month of the system clock (as the routes take them), faked at instants given
// in UTC with the Sarajevo wall time in the comments (CET = UTC+1, CEST = UTC+2).
describe("credit day and month on the system clock", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["Tue 10:00", "2026-12-01T09:00:00Z", "2026-12-01", "2026-12-01"],
    ["Tue 23:59", "2026-12-01T22:59:00Z", "2026-12-01", "2026-12-01"],
    // The credit day changes with the Sarajevo day, while UTC and London are still on the old one.
    ["Wed 00:01", "2026-12-01T23:01:00Z", "2026-12-02", "2026-12-01"],
    ["Wed 01:01", "2026-12-02T00:01:00Z", "2026-12-02", "2026-12-01"],
    // The credit month changes at 00:00 on the 1st.
    ["Mon 30 Nov 23:59", "2026-11-30T22:59:00Z", "2026-11-30", "2026-11-01"],
    ["Tue 1 Dec 00:01", "2026-11-30T23:01:00Z", "2026-12-01", "2026-12-01"],
    ["Tue 1 Dec 00:59", "2026-11-30T23:59:00Z", "2026-12-01", "2026-12-01"],
    ["Sat 10:00", "2026-12-05T09:00:00Z", "2026-12-05", "2026-12-01"],
    ["Sun 23:59", "2026-12-06T22:59:00Z", "2026-12-06", "2026-12-01"],
    // Spring DST Sunday: 02:00 CET -> 03:00 CEST.
    ["Sun 28 Mar 2027 00:30 CET", "2027-03-27T23:30:00Z", "2027-03-28", "2027-03-01"],
    ["Sun 28 Mar 2027 01:59 CET", "2027-03-28T00:59:00Z", "2027-03-28", "2027-03-01"],
    ["Sun 28 Mar 2027 03:00 CEST", "2027-03-28T01:00:00Z", "2027-03-28", "2027-03-01"],
    ["Mon 29 Mar 2027 00:01 CEST", "2027-03-28T22:01:00Z", "2027-03-29", "2027-03-01"],
    // Autumn DST Sunday: 03:00 CEST -> 02:00 CET.
    ["Sat 24 Oct 2026 23:59 CEST", "2026-10-24T21:59:00Z", "2026-10-24", "2026-10-01"],
    ["Sun 25 Oct 2026 00:30 CEST", "2026-10-24T22:30:00Z", "2026-10-25", "2026-10-01"],
    ["Sun 25 Oct 2026 02:30 CET (the second 02:30)", "2026-10-25T01:30:00Z", "2026-10-25", "2026-10-01"],
    ["Mon 26 Oct 2026 00:01 CET", "2026-10-25T23:01:00Z", "2026-10-26", "2026-10-01"],
    // The month change on the DST months.
    ["Wed 31 Mar 2027 23:59 CEST", "2027-03-31T21:59:00Z", "2027-03-31", "2027-03-01"],
    ["Thu 1 Apr 2027 00:01 CEST", "2027-03-31T22:01:00Z", "2027-04-01", "2027-04-01"],
    ["Sat 31 Oct 2026 23:59 CET", "2026-10-31T22:59:00Z", "2026-10-31", "2026-10-01"],
    ["Sun 1 Nov 2026 00:01 CET", "2026-10-31T23:01:00Z", "2026-11-01", "2026-11-01"],
  ])("%s", (_, instant, day, month) => {
    vi.setSystemTime(new Date(instant));
    expect(creditDay(new Date())).toBe(day);
    expect(creditMonth(new Date())).toBe(month);
  });
});
