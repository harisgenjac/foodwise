import { formatPauseEnd, isPaused, pauseUntil } from "./orderPause.js";
import { t } from "../test/utils.js";
import { freezeClock } from "../test/clock.js";

// Local times, like the store's own clock.
const NOW = new Date(2026, 10, 16, 10, 15);

describe("pauseUntil", () => {
  it("adds the chosen length, ends the day at midnight, or has no end", () => {
    expect(pauseUntil("30m", NOW)).toBe(new Date(2026, 10, 16, 10, 45).toISOString());
    expect(pauseUntil("4h", NOW)).toBe(new Date(2026, 10, 16, 14, 15).toISOString());
    expect(pauseUntil("endOfDay", NOW)).toBe(new Date(2026, 10, 17, 0, 0).toISOString());
    expect(pauseUntil("untilResumed", NOW)).toBeNull();
  });
});

describe("formatPauseEnd", () => {
  it("shows the time today, the date on another day, and the end of today at midnight", () => {
    expect(formatPauseEnd(new Date(2026, 10, 16, 14, 5).toISOString(), t, NOW)).toBe(
      t("orderPause.untilTime", { time: "14:05" }),
    );
    expect(formatPauseEnd(new Date(2026, 10, 18, 9, 0).toISOString(), t, NOW)).toBe(
      t("orderPause.untilDate", { date: "18.11.", time: "09:00" }),
    );
    expect(formatPauseEnd(new Date(2026, 10, 17, 0, 0).toISOString(), t, NOW)).toBe(t("orderPause.untilEndOfDay"));
    expect(formatPauseEnd(null, t, NOW)).toBe(t("orderPause.untilResumed"));
  });
});

describe("isPaused", () => {
  it("is on without an end or before it, and off after it", () => {
    expect(isPaused({ orders_paused: true, orders_paused_until: null }, NOW)).toBe(true);
    expect(isPaused({ orders_paused: true, orders_paused_until: new Date(2026, 10, 16, 11).toISOString() }, NOW)).toBe(true);
    expect(isPaused({ orders_paused: true, orders_paused_until: new Date(2026, 10, 16, 10).toISOString() }, NOW)).toBe(false);
    expect(isPaused({ orders_paused: false, orders_paused_until: null }, NOW)).toBe(false);
    expect(isPaused(null, NOW)).toBe(false);
  });
});

// The page's own clock (no `now` passed), at reference instants in Europe/Sarajevo.
describe("pause end at reference times", () => {
  const ends = (option: Parameters<typeof pauseUntil>[0]) => formatPauseEnd(pauseUntil(option), t);

  it("at 10:00 ends later today", () => {
    freezeClock(new Date(2026, 10, 18, 10, 0));
    expect(ends("1h")).toBe(t("orderPause.untilTime", { time: "11:00" }));
    expect(ends("endOfDay")).toBe(t("orderPause.untilEndOfDay"));
  });

  it("at 23:59 ends on the next day, shown with its date", () => {
    freezeClock(new Date(2026, 10, 18, 23, 59));
    expect(ends("30m")).toBe(t("orderPause.untilDate", { date: "19.11.", time: "00:29" }));
    expect(pauseUntil("endOfDay")).toBe(new Date(2026, 10, 19, 0, 0).toISOString());
    expect(ends("endOfDay")).toBe(t("orderPause.untilEndOfDay"));
  });

  it("at 00:01 ends today, and the end of the day is the coming midnight", () => {
    freezeClock(new Date(2026, 10, 19, 0, 1));
    expect(ends("4h")).toBe(t("orderPause.untilTime", { time: "04:01" }));
    expect(pauseUntil("endOfDay")).toBe(new Date(2026, 10, 20, 0, 0).toISOString());
    expect(ends("endOfDay")).toBe(t("orderPause.untilEndOfDay"));
  });

  it("crosses a month end with the date of the next month", () => {
    freezeClock(new Date(2026, 10, 30, 22, 30));
    expect(ends("2h")).toBe(t("orderPause.untilDate", { date: "01.12.", time: "00:30" }));
  });

  it("counts real time across the spring DST change (Sunday 28 March 2027)", () => {
    // 01:30 CET; an hour later the clocks have jumped from 02:00 to 03:00.
    freezeClock(new Date("2027-03-28T01:30:00+01:00"));
    expect(ends("1h")).toBe(t("orderPause.untilTime", { time: "03:30" }));
    // The day has 23 hours; the end of the day is still local midnight.
    expect(pauseUntil("endOfDay")).toBe("2027-03-28T22:00:00.000Z");
    expect(ends("endOfDay")).toBe(t("orderPause.untilEndOfDay"));
  });

  it("counts real time across the autumn DST change (Sunday 25 October 2026)", () => {
    // 02:30 CEST; an hour later it is 02:30 again, in CET.
    freezeClock(new Date("2026-10-25T02:30:00+02:00"));
    expect(pauseUntil("1h")).toBe("2026-10-25T01:30:00.000Z");
    expect(ends("1h")).toBe(t("orderPause.untilTime", { time: "02:30" }));
    // The day has 25 hours; the end of the day is still local midnight.
    expect(pauseUntil("endOfDay")).toBe("2026-10-25T23:00:00.000Z");
    expect(ends("endOfDay")).toBe(t("orderPause.untilEndOfDay"));
  });

  it("is the same on a weekend", () => {
    freezeClock(new Date(2026, 10, 21, 18, 0)); // Saturday
    expect(ends("30m")).toBe(t("orderPause.untilTime", { time: "18:30" }));
    expect(isPaused({ orders_paused: true, orders_paused_until: pauseUntil("30m") })).toBe(true);
  });
});
