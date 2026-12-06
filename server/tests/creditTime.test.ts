import { creditDay, creditMonth, monthEnd, nextMonth } from "../src/utils/creditTime.js";
import { isRefundEligible } from "../src/services/creditService.js";

// The credit day changes at 00:00 Europe/London = 01:00 in Sarajevo, winter and summer alike.
// Times below are Sarajevo wall-clock times with their UTC offset.
describe("credit day boundary (Europe/London)", () => {
  it.each([
    ["winter (CET / GMT)", "2026-01-15T00:59:00+01:00", "2026-01-15T01:01:00+01:00", "2026-01-14", "2026-01-15"],
    ["summer (CEST / BST)", "2026-07-15T00:59:00+02:00", "2026-07-15T01:01:00+02:00", "2026-07-14", "2026-07-15"],
    // Europe switches to summer time on 2026-03-29 at 01:00 UTC, after these instants.
    ["the night of the spring switch", "2026-03-29T00:59:00+01:00", "2026-03-29T01:01:00+01:00", "2026-03-28", "2026-03-29"],
    ["the first night after the spring switch", "2026-03-30T00:59:00+02:00", "2026-03-30T01:01:00+02:00", "2026-03-29", "2026-03-30"],
    // And back to winter time on 2026-10-25 at 01:00 UTC.
    ["the night of the autumn switch", "2026-10-25T00:59:00+02:00", "2026-10-25T01:01:00+02:00", "2026-10-24", "2026-10-25"],
    ["the first night after the autumn switch", "2026-10-26T00:59:00+01:00", "2026-10-26T01:01:00+01:00", "2026-10-25", "2026-10-26"],
  ])("%s: 00:59 Sarajevo is still the old day, 01:01 the new one", (_, before, after, oldDay, newDay) => {
    expect(creditDay(new Date(before))).toBe(oldDay);
    expect(creditDay(new Date(after))).toBe(newDay);
  });

  it.each([
    ["winter", "2026-01-14T10:00:00+01:00", "2026-01-15T00:59:00+01:00", "2026-01-15T01:01:00+01:00"],
    ["summer", "2026-07-14T10:00:00+02:00", "2026-07-15T00:59:00+02:00", "2026-07-15T01:01:00+02:00"],
    ["spring switch", "2026-03-28T10:00:00+01:00", "2026-03-29T00:59:00+01:00", "2026-03-29T01:01:00+01:00"],
    ["autumn switch", "2026-10-24T10:00:00+02:00", "2026-10-25T00:59:00+02:00", "2026-10-25T01:01:00+02:00"],
  ])("same-day refund (%s): allowed at 00:59 Sarajevo, not at 01:01", (_, chargedAt, before, after) => {
    expect(isRefundEligible(new Date(chargedAt), new Date(before))).toBe(true);
    expect(isRefundEligible(new Date(chargedAt), new Date(after))).toBe(false);
  });

  it("starts the credit month at 00:00 London on the 1st (01:00 Sarajevo)", () => {
    expect(creditMonth(new Date("2026-11-01T00:30:00+01:00"))).toBe("2026-10-01");
    expect(creditMonth(new Date("2026-11-01T01:30:00+01:00"))).toBe("2026-11-01");
    expect(creditMonth(new Date("2026-08-01T00:59:00+02:00"))).toBe("2026-07-01");
    expect(creditMonth(new Date("2026-08-01T01:01:00+02:00"))).toBe("2026-08-01");
  });

  it("computes the next month and the last day of a month", () => {
    expect(nextMonth("2026-12-01")).toBe("2027-01-01");
    expect(nextMonth("2026-01-01")).toBe("2026-02-01");
    expect(monthEnd("2028-02-01")).toBe("2028-02-29");
    expect(monthEnd("2026-02-01")).toBe("2026-02-28");
    expect(monthEnd("2026-12-01")).toBe("2026-12-31");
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
    // The Sarajevo day has changed, the credit day only at 01:00.
    ["Wed 00:01", "2026-12-01T23:01:00Z", "2026-12-01", "2026-12-01"],
    ["Wed 01:01", "2026-12-02T00:01:00Z", "2026-12-02", "2026-12-01"],
    // The credit month changes at 01:00 on the 1st.
    ["Tue 1 Dec 00:30", "2026-11-30T23:30:00Z", "2026-11-30", "2026-11-01"],
    ["Tue 1 Dec 01:30", "2026-12-01T00:30:00Z", "2026-12-01", "2026-12-01"],
    ["Sat 10:00", "2026-12-05T09:00:00Z", "2026-12-05", "2026-12-01"],
    ["Sun 23:59", "2026-12-06T22:59:00Z", "2026-12-06", "2026-12-01"],
    // Spring DST Sunday: 02:00 CET -> 03:00 CEST (London 01:00 GMT -> 02:00 BST).
    ["Sun 28 Mar 2027 00:30 CET", "2027-03-27T23:30:00Z", "2027-03-27", "2027-03-01"],
    ["Sun 28 Mar 2027 01:59 CET", "2027-03-28T00:59:00Z", "2027-03-28", "2027-03-01"],
    ["Sun 28 Mar 2027 03:00 CEST", "2027-03-28T01:00:00Z", "2027-03-28", "2027-03-01"],
    ["Mon 29 Mar 2027 00:59 CEST", "2027-03-28T22:59:00Z", "2027-03-28", "2027-03-01"],
    // Autumn DST Sunday: 03:00 CEST -> 02:00 CET (London 02:00 BST -> 01:00 GMT).
    ["Sun 25 Oct 2026 00:30 CEST", "2026-10-24T22:30:00Z", "2026-10-24", "2026-10-01"],
    ["Sun 25 Oct 2026 01:30 CEST", "2026-10-24T23:30:00Z", "2026-10-25", "2026-10-01"],
    ["Sun 25 Oct 2026 02:30 CET (the second 02:30)", "2026-10-25T01:30:00Z", "2026-10-25", "2026-10-01"],
    ["Mon 26 Oct 2026 00:59 CET", "2026-10-25T23:59:00Z", "2026-10-25", "2026-10-01"],
  ])("%s", (_, instant, day, month) => {
    vi.setSystemTime(new Date(instant));
    expect(creditDay(new Date())).toBe(day);
    expect(creditMonth(new Date())).toBe(month);
  });
});
