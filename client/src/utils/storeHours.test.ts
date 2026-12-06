import { openState, openStateText } from "./storeHours.js";
import { WEEKDAYS, type Schedule } from "./schedule.js";
import { t } from "../test/utils.js";
import { freezeClock } from "../test/clock.js";

const hours = { open: "08:00", close: "20:00" };
const weekdays = Object.fromEntries(WEEKDAYS.map((day) => [day, day === "sat" || day === "sun" ? null : hours])) as Schedule;
// Wednesday 2026-11-18 and Friday 2026-11-20, local time.
const at = (day: number, time: string) => new Date(`2026-11-${day}T${time}:00`);

describe("openState", () => {
  it("is open until the closing time", () => {
    expect(openState(weekdays, at(18, "10:00"))).toEqual({ open: true, closes: "20:00" });
    expect(openStateText(openState(weekdays, at(18, "10:00"))!, t)).toBe("Otvoreno · do 20:00");
  });

  it("opens later today before the opening time", () => {
    expect(openStateText(openState(weekdays, at(18, "06:30"))!, t)).toBe("Zatvoreno · otvara u 08:00");
  });

  it("opens tomorrow after closing", () => {
    expect(openStateText(openState(weekdays, at(18, "21:00"))!, t)).toBe("Zatvoreno · otvara sutra u 08:00");
  });

  it("names the day when the next opening is later", () => {
    expect(openState(weekdays, at(20, "21:00"))).toEqual({ open: false, opensAt: "08:00", when: "mon" });
    expect(openStateText(openState(weekdays, at(20, "21:00"))!, t)).toBe("Zatvoreno · otvara u ponedjeljak u 08:00");
  });

  it("is closed with no opening for a week without hours, and nothing without a schedule", () => {
    const closed = Object.fromEntries(WEEKDAYS.map((day) => [day, null])) as Schedule;
    expect(openStateText(openState(closed, at(18, "10:00"))!, t)).toBe("Zatvoreno");
    expect(openState(null)).toBeNull();
  });
});

// The page's own clock (no `now` passed), at reference instants in Europe/Sarajevo.
describe("openState at reference times", () => {
  const everyDay = Object.fromEntries(WEEKDAYS.map((day) => [day, hours])) as Schedule;
  const text = () => openStateText(openState(weekdays)!, t);

  it("is open at 10:00 on a weekday", () => {
    freezeClock(new Date(2026, 10, 18, 10, 0)); // Wednesday
    expect(text()).toBe("Otvoreno · do 20:00");
  });

  it("is closed at 23:59 and opens tomorrow", () => {
    freezeClock(new Date(2026, 10, 18, 23, 59));
    expect(text()).toBe("Zatvoreno · otvara sutra u 08:00");
  });

  it("is closed at 00:01 and opens later today", () => {
    freezeClock(new Date(2026, 10, 19, 0, 1)); // Thursday
    expect(text()).toBe("Zatvoreno · otvara u 08:00");
  });

  it("names Monday from Friday night and Saturday, and says tomorrow on Sunday", () => {
    freezeClock(new Date(2026, 10, 20, 23, 59)); // Friday
    expect(text()).toBe("Zatvoreno · otvara u ponedjeljak u 08:00");
    freezeClock(new Date(2026, 10, 21, 0, 1)); // Saturday
    expect(text()).toBe("Zatvoreno · otvara u ponedjeljak u 08:00");
    freezeClock(new Date(2026, 10, 22, 12, 0)); // Sunday
    expect(text()).toBe("Zatvoreno · otvara sutra u 08:00");
    freezeClock(new Date(2026, 10, 22, 23, 59));
    expect(text()).toBe("Zatvoreno · otvara sutra u 08:00");
  });

  it("goes by the local clock on the spring DST Sunday (28 March 2027)", () => {
    freezeClock(new Date("2027-03-28T01:59:00+01:00"));
    expect(openState(everyDay)).toEqual({ open: false, opensAt: "08:00", when: "today" });
    // One minute later the clocks show 03:00.
    freezeClock(new Date("2027-03-28T03:00:00+02:00"));
    expect(openState(everyDay)).toEqual({ open: false, opensAt: "08:00", when: "today" });
    freezeClock(new Date("2027-03-28T08:00:00+02:00"));
    expect(openState(everyDay)).toEqual({ open: true, closes: "20:00" });
    freezeClock(new Date("2027-03-28T20:00:00+02:00"));
    expect(openState(everyDay)).toEqual({ open: false, opensAt: "08:00", when: "tomorrow" });
  });

  it("goes by the local clock on the autumn DST Sunday (25 October 2026)", () => {
    freezeClock(new Date("2026-10-25T07:59:00+01:00"));
    expect(openState(everyDay)).toEqual({ open: false, opensAt: "08:00", when: "today" });
    freezeClock(new Date("2026-10-25T19:59:00+01:00"));
    expect(openState(everyDay)).toEqual({ open: true, closes: "20:00" });
  });
});
