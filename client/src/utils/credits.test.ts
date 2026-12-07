import {
  CREDIT_TIMEZONE,
  creditDay,
  creditDaysLeft,
  creditMonthEnd,
  creditMonthStarted,
  currentCreditMonth,
  formatCreditMonth,
  getCreditError,
  nextCreditMonth,
  usageBarColor,
  usagePercent,
} from "./credits.js";
import { axiosError, creditError } from "../test/utils.js";

describe("getCreditError", () => {
  it("reads the 402 INSUFFICIENT_CREDITS body", () => {
    expect(getCreditError(creditError(true))).toEqual({ hasActiveSubscription: true, actionUrl: "/my-profile#topup" });
    expect(getCreditError(creditError(false))).toEqual({
      hasActiveSubscription: false,
      actionUrl: "/my-profile#subscription",
    });
  });

  it("ignores every other error", () => {
    expect(getCreditError(axiosError(400, "Not enough product available."))).toBeNull();
    expect(getCreditError(axiosError(402, "Something else"))).toBeNull();
    expect(getCreditError(new Error("network"))).toBeNull();
  });
});

describe("usage bar", () => {
  it("is success up to 70%, warning above 70% and below 90%, danger from 90%", () => {
    expect(usageBarColor(0)).toBe("bg-success-600");
    expect(usageBarColor(70)).toBe("bg-success-600");
    expect(usageBarColor(70.01)).toBe("bg-warning-500");
    expect(usageBarColor(89.99)).toBe("bg-warning-500");
    expect(usageBarColor(90)).toBe("bg-danger-500");
    expect(usageBarColor(100)).toBe("bg-danger-500");
  });

  it("computes the used share, 0 without credits", () => {
    expect(usagePercent(10, 50)).toBe(20);
    expect(usagePercent(0, 0)).toBe(0);
    expect(usagePercent(7, 5)).toBe(100);
  });
});

describe("credit months", () => {
  // Credit days and months change at 00:00 in Europe/Sarajevo (UTC+1 in winter, UTC+2 in summer).
  it("change at 00:00 Sarajevo time", () => {
    // 31 December 2026 at 23:59 Sarajevo (22:59Z): still December.
    expect(creditDay(new Date("2026-12-31T22:59:00Z"))).toBe("2026-12-31");
    expect(currentCreditMonth(new Date("2026-12-31T22:59:00Z"))).toBe("2026-12-01");
    // 1 January 2027 at 00:01 and at 00:59 Sarajevo (still 31 December in UTC and London).
    expect(currentCreditMonth(new Date("2026-12-31T23:01:00Z"))).toBe("2027-01-01");
    expect(currentCreditMonth(new Date("2026-12-31T23:59:00Z"))).toBe("2027-01-01");
  });

  it("change at 00:00 Sarajevo time on the months of the DST switches", () => {
    // 31 March 2027 at 23:59 CEST (21:59Z) is March; 1 April at 00:01 CEST (22:01Z) is April.
    expect(currentCreditMonth(new Date("2027-03-31T21:59:00Z"))).toBe("2027-03-01");
    expect(currentCreditMonth(new Date("2027-03-31T22:01:00Z"))).toBe("2027-04-01");
    // 31 October 2026 at 23:59 CET (22:59Z) is October; 1 November at 00:01 CET (23:01Z) is November.
    expect(currentCreditMonth(new Date("2026-10-31T22:59:00Z"))).toBe("2026-10-01");
    expect(currentCreditMonth(new Date("2026-10-31T23:01:00Z"))).toBe("2026-11-01");
  });

  it("know whether the month has started (any day but its first)", () => {
    expect(creditMonthStarted(new Date("2026-12-31T22:59:00Z"))).toBe(true); // 31 Dec 23:59
    expect(creditMonthStarted(new Date("2026-12-31T23:01:00Z"))).toBe(false); // 1 Jan 00:01
    expect(creditMonthStarted(new Date("2026-12-31T23:59:00Z"))).toBe(false); // 1 Jan 00:59
    expect(creditMonthStarted(new Date("2027-01-01T23:01:00Z"))).toBe(true); // 2 Jan 00:01
  });

  it("count the days left from the Sarajevo credit day", () => {
    // 1 January 2027 at 00:30 Sarajevo, still 31 December in UTC.
    expect(creditDaysLeft("2027-01-31", new Date("2026-12-31T23:30:00Z"))).toBe(30);
    expect(creditDaysLeft("2026-12-31", new Date("2026-12-31T23:30:00Z"))).toBe(0);
  });

  it("follow Sarajevo whatever the browser's time zone (the zone is explicit)", () => {
    expect(CREDIT_TIMEZONE).toBe("Europe/Sarajevo");
  });

  it("compute the next month, the last day and a label", () => {
    expect(nextCreditMonth("2026-12-01")).toBe("2027-01-01");
    expect(creditMonthEnd("2028-02-01")).toBe("2028-02-29");
    expect(formatCreditMonth("2026-10-01", ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"])).toBe(
      "Oct 2026",
    );
  });
});

// The client's credit day and month must be the server's (server/src/utils/creditTime.ts): the same
// instants give the same day and month. The server module is loaded at run time (not type-checked
// here, the client has no Node types).
describe("credit time matches the server", () => {
  const modules = import.meta.glob("../../../server/src/utils/creditTime.ts", { eager: true }) as Record<
    string,
    { creditDay: (instant: Date) => string; creditMonth: (instant: Date) => string }
  >;
  const server = Object.values(modules)[0]!;

  it.each([
    ["31st 23:59 Sarajevo", "2026-12-31T22:59:00Z"],
    ["1st 00:01 Sarajevo", "2026-12-31T23:01:00Z"],
    ["1st 00:59 Sarajevo", "2026-12-31T23:59:00Z"],
    ["1st 01:01 Sarajevo", "2027-01-01T00:01:00Z"],
    ["31 March 23:59 CEST", "2027-03-31T21:59:00Z"],
    ["1 April 00:01 CEST", "2027-03-31T22:01:00Z"],
    ["31 October 23:59 CET", "2026-10-31T22:59:00Z"],
    ["1 November 00:01 CET", "2026-10-31T23:01:00Z"],
    ["the spring DST night", "2027-03-28T01:30:00Z"],
    ["the autumn DST night", "2026-10-25T01:30:00Z"],
    ["an ordinary noon", "2026-12-09T11:00:00Z"],
  ])("on %s", (_name, iso) => {
    const instant = new Date(iso);
    expect(creditDay(instant)).toBe(server.creditDay(instant));
    expect(currentCreditMonth(instant)).toBe(server.creditMonth(instant));
  });
});
