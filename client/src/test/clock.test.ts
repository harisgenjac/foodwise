import { NOW, at, freezeClock, inMinutes } from "./clock.js";

describe("the tests' clock", () => {
  it("runs in Europe/Sarajevo", () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("Europe/Sarajevo");
    // CET in winter, CEST in summer.
    expect(new Date(2030, 0, 9).getTimezoneOffset()).toBe(-60);
    expect(new Date(2030, 6, 9).getTimezoneOffset()).toBe(-120);
  });

  it("freezes Date at NOW and leaves the other timers real", async () => {
    expect(Date.now()).toBe(NOW.getTime());
    expect(new Date().getTime()).toBe(NOW.getTime());
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(Date.now()).toBe(NOW.getTime());
  });

  it("builds local times on the current day and moments relative to now", () => {
    freezeClock(new Date(2030, 0, 9, 12, 0));
    expect(at(13, 30)).toEqual(new Date(2030, 0, 9, 13, 30));
    expect(at(9, 0, -1)).toEqual(new Date(2030, 0, 8, 9, 0));
    expect(at(0, 0, 1)).toEqual(new Date(2030, 0, 10, 0, 0));
    expect(inMinutes(90)).toEqual(new Date(2030, 0, 9, 13, 30));
  });

  it("gives every test NOW again after a test moved or faked the clock", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2031, 5, 1));
  });

  it("is back at NOW", () => {
    expect(Date.now()).toBe(NOW.getTime());
  });
});
