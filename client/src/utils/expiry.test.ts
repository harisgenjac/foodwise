import {
  dateInDays,
  daysFromToday,
  formatDateTyping,
  formatDisplayDate,
  formatTimeTyping,
  getDaysUntilExpiry,
  parseDisplayDate,
  parseTimeInput,
  toDateInput,
} from "./expiry.js";
import { makeProduct } from "../test/utils.js";
import { freezeClock } from "../test/clock.js";

describe("expiry utils", () => {
  beforeEach(() => {
    // 20 Oct 2026, 23:30 local time: late enough that a UTC conversion would change the date in UTC+ zones.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 20, 23, 30));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("formats a date as local YYYY-MM-DD", () => {
    expect(toDateInput(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });

  it("returns dates relative to today, across month ends", () => {
    expect(dateInDays(0)).toBe("2026-10-20");
    expect(dateInDays(12)).toBe("2026-11-01");
  });

  it("shows a date as dd.mm.yyyy.", () => {
    expect(formatDisplayDate("2026-03-05")).toBe("05.03.2026.");
    expect(formatDisplayDate("")).toBe("");
  });

  it("reads dd/mm/yyyy, also with single digits and other separators", () => {
    expect(parseDisplayDate("05/03/2026")).toBe("2026-03-05");
    expect(parseDisplayDate(" 5/3/2026 ")).toBe("2026-03-05");
    expect(parseDisplayDate("5.3.2026")).toBe("2026-03-05");
    expect(parseDisplayDate("29-02-2028")).toBe("2028-02-29");
    // The shown date ends with a dot, which DateInput drops before parsing.
    expect(parseDisplayDate(formatDisplayDate("2026-12-31").replace(/.$/, ""))).toBe("2026-12-31");
    // Eight digits typed on a phone's number pad.
    expect(parseDisplayDate("05112026")).toBe("2026-11-05");
    expect(parseDisplayDate("31022026")).toBeNull();
  });

  it("rejects impossible dates and other text", () => {
    for (const text of ["31/02/2026", "29/02/2027", "13/13/2026", "00/01/2026", "2026-03-05", "05/03/26", "abc", ""]) {
      expect(parseDisplayDate(text)).toBeNull();
    }
  });

  it("counts whole days from today", () => {
    expect(daysFromToday("2026-10-20")).toBe(0);
    expect(daysFromToday("2026-10-23")).toBe(3);
    expect(daysFromToday("2026-10-19")).toBe(-1);
  });

  it("prefers the server-computed days_until_expiry", () => {
    expect(getDaysUntilExpiry(makeProduct({ days_until_expiry: 7, expiry_date: "2026-10-21" }))).toBe(7);
  });

  it("falls back to the expiry date", () => {
    const { days_until_expiry: _unused, ...product } = makeProduct({ expiry_date: "2026-10-22" });
    expect(getDaysUntilExpiry(product)).toBe(2);
  });

  it("masks typed digits as dd/mm/yyyy", () => {
    // [next text, previous text, shown text]
    const typing: [string, string, string][] = [
      ["0", "", "0"],
      ["05", "0", "05/"],
      ["05/1", "05/", "05/1"],
      ["05/11", "05/1", "05/11/"],
      ["05/11/2026", "05/11/202", "05/11/2026"],
      ["05/11/20267", "05/11/2026", "05/11/2026"],
      ["05112026", "", "05/11/2026"],
      ["5/", "5", "05/"],
      ["05/3/", "05/3", "05/03/"],
    ];
    for (const [next, previous, shown] of typing) {
      expect(formatDateTyping(next, previous)).toBe(shown);
    }
  });

  it("does not add a slash back while deleting", () => {
    expect(formatDateTyping("05", "05/")).toBe("05");
    expect(formatDateTyping("05/11", "05/11/")).toBe("05/11");
    expect(formatDateTyping("05/1", "05/11")).toBe("05/1");
    expect(formatDateTyping("", "0")).toBe("");
  });

  it("reads dots and dashes as slashes, and leaves other text as typed", () => {
    expect(formatDateTyping("5.11.2026", "")).toBe("05/11/2026");
    expect(formatDateTyping("31/.", "31/")).toBe("31/");
    expect(formatDateTyping("5-11", "5-1")).toBe("05/11/");
    expect(formatDateTyping("5a", "5")).toBe("5a");
  });

  it("reads a typed 24-hour time as HH:MM", () => {
    expect(parseTimeInput("14:30")).toBe("14:30");
    expect(parseTimeInput("14.30")).toBe("14:30");
    expect(parseTimeInput("1430")).toBe("14:30");
    expect(parseTimeInput("930")).toBe("09:30");
    expect(parseTimeInput("9:05")).toBe("09:05");
    expect(parseTimeInput("9")).toBe("09:00");
    expect(parseTimeInput("0")).toBe("00:00");
    expect(parseTimeInput("23:59")).toBe("23:59");
    expect(parseTimeInput(" 08:15 ")).toBe("08:15");
    expect(parseTimeInput("14:")).toBe("14:00");
  });

  it("rejects a time outside 00:00-23:59 or in another format", () => {
    for (const text of ["24:00", "12:60", "9:5", "14:3", "12345", "2pm", "ab", "", "  "]) {
      expect(parseTimeInput(text)).toBeNull();
    }
  });

  it("masks a typed time as HH:MM", () => {
    // Each case is the field's text after one keystroke or paste, and the text before it.
    const typing: [string, string, string][] = [
      ["1", "", "1"],
      ["14", "1", "14:"],
      ["14:3", "14:", "14:3"],
      ["14:30", "14:3", "14:30"],
      ["9", "", "09:"],
      ["2", "", "2"],
      ["1:", "1", "01:"],
      ["1.", "1", "01:"],
      ["14::", "14:", "14:"],
      ["14:.", "14:", "14:"],
      ["14:a", "14:", "14:"],
      ["14:305", "14:30", "14:30"],
      ["14.30", "", "14:30"],
      ["930", "", "09:30"],
    ];
    for (const [next, previous, shown] of typing) {
      expect(formatTimeTyping(next, previous)).toBe(shown);
    }
  });

  it("clamps the hour to 23 and the minutes to 59", () => {
    expect(formatTimeTyping("29", "2")).toBe("23:");
    expect(formatTimeTyping("24", "2")).toBe("23:");
    expect(formatTimeTyping("20", "2")).toBe("20:");
    expect(formatTimeTyping("23", "2")).toBe("23:");
    expect(formatTimeTyping("23:7", "23:")).toBe("23:59");
    expect(formatTimeTyping("14:5", "14:")).toBe("14:5");
    expect(formatTimeTyping("2999", "")).toBe("23:59");
    expect(formatTimeTyping("1460", "")).toBe("14:59");
  });

  it("does not add the colon or the zero back while deleting", () => {
    expect(formatTimeTyping("14", "14:")).toBe("14");
    expect(formatTimeTyping("09", "09:")).toBe("09");
    expect(formatTimeTyping("9", "09")).toBe("9");
    expect(formatTimeTyping("14:3", "14:30")).toBe("14:3");
  });
});

// Today's date by the local clock, at reference instants in Europe/Sarajevo.
describe("expiry days at reference times", () => {
  const product = (expiry_date: string) => {
    const { days_until_expiry: _unused, ...rest } = makeProduct({ expiry_date });
    return rest;
  };

  it("at 10:00 counts today as 0 and tomorrow as 1", () => {
    freezeClock(new Date(2026, 10, 18, 10, 0));
    expect(dateInDays(0)).toBe("2026-11-18");
    expect(daysFromToday("2026-11-19")).toBe(1);
    expect(getDaysUntilExpiry(product("2026-11-18"))).toBe(0);
  });

  it("at 23:59 still counts the day that is ending as today", () => {
    freezeClock(new Date(2026, 10, 18, 23, 59));
    expect(dateInDays(0)).toBe("2026-11-18");
    expect(dateInDays(1)).toBe("2026-11-19");
    expect(daysFromToday("2026-11-18")).toBe(0);
    expect(getDaysUntilExpiry(product("2026-11-19"))).toBe(1);
  });

  it("at 00:01 has moved on to the new day, across a year end", () => {
    freezeClock(new Date(2027, 0, 1, 0, 1));
    expect(dateInDays(0)).toBe("2027-01-01");
    expect(dateInDays(-1)).toBe("2026-12-31");
    expect(daysFromToday("2026-12-31")).toBe(-1);
    expect(getDaysUntilExpiry(product("2026-12-31"))).toBe(-1);
  });

  it("counts whole days across the spring DST change (a 23-hour day)", () => {
    freezeClock(new Date(2027, 2, 27, 23, 30)); // Saturday evening before the change
    expect(dateInDays(1)).toBe("2027-03-28");
    expect(daysFromToday("2027-03-28")).toBe(1);
    expect(daysFromToday("2027-03-29")).toBe(2);
    expect(getDaysUntilExpiry(product("2027-03-29"))).toBe(2);
  });

  it("counts whole days across the autumn DST change (a 25-hour day)", () => {
    freezeClock(new Date(2026, 9, 24, 23, 30)); // Saturday evening before the change
    expect(dateInDays(1)).toBe("2026-10-25");
    expect(dateInDays(2)).toBe("2026-10-26");
    expect(daysFromToday("2026-10-26")).toBe(2);
    expect(getDaysUntilExpiry(product("2026-10-26"))).toBe(2);
    freezeClock(new Date(2026, 9, 25, 23, 59)); // the long Sunday's last minute
    expect(dateInDays(1)).toBe("2026-10-26");
    expect(daysFromToday("2026-10-25")).toBe(0);
  });
});
