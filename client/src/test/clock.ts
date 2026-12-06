// The tests' clock. Every test runs in Europe/Sarajevo (TZ in vite.config.ts) with Date frozen at
// NOW (setup.ts freezes it before each test file loads and again before every test); setTimeout,
// setInterval and the rest stay real, so waitFor, findBy*, the 500 ms useFetch debounce and toasts
// work as usual. A test that needs another moment calls freezeClock(instant); a test that fakes more
// (vi.useFakeTimers()) starts from the frozen time, and the next test gets NOW back.

// Wednesday 9 January 2030, 12:00 in Sarajevo (CET, UTC+1): a weekday at noon, far from midnight,
// a month end and a DST change, so "today", "tomorrow" and the open hours are plain.
export const NOON = new Date("2030-01-09T12:00:00+01:00");

// TEST_NOW (an ISO instant such as "2026-12-06T22:59:00Z") replaces NOW for a proof run, to show
// that a test does not depend on the time of day: TEST_NOW=2026-12-06T22:59:00Z npx vitest run
function testNow(): Date {
  // Vitest links import.meta.env to the process environment, so the shell's TEST_NOW is here.
  const value: string | undefined = import.meta.env.TEST_NOW;
  if (!value) return NOON;
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) throw new Error(`TEST_NOW is not a valid ISO instant: "${value}"`);
  return instant;
}

export const NOW = testNow();

// Freezes Date (only Date) at the instant; the other timers stay real.
export function freezeClock(instant: Date | string | number = NOW) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(instant);
}

// A local time on the clock's current day (dayOffset -1 = yesterday, 1 = tomorrow).
export const at = (hours: number, minutes = 0, dayOffset = 0) => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, hours, minutes);
};

// The moment `minutes` from the clock's current time (negative = ago).
export const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000);
