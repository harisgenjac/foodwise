import pool from "../src/config/db.js";

// Every test file gets its own module graph, so each one closes its own pool.
afterAll(async () => {
  await pool.end();
});

// Midnight guard. The tests run against a real database whose NOW(), CURRENT_DATE and
// LOCALTIMESTAMP follow the real clock in Europe/Sarajevo, so vi.setSystemTime cannot move them.
// Near midnight "today" in the tests and in the database can disagree (a pickup at 23:59 is
// already past, a ready time 5 minutes ahead falls on tomorrow), so no test starts from 23:45
// Sarajevo time: it waits until 00:00:05. No single test lasts 15 minutes, so a test that starts
// before 23:45 ends before midnight. The real Date and setTimeout are captured here, before any
// test file can fake them.
const RealDate = globalThis.Date;
const realSetTimeout = globalThis.setTimeout;
const GUARD_TIMEZONE = "Europe/Sarajevo";
const GUARD_FROM_MINUTE = 23 * 60 + 45;
const RESUME_AFTER_MIDNIGHT_MS = 5_000;

const sarajevoClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: GUARD_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

// Milliseconds to wait before a test may start: 0 outside the last 15 minutes of the day.
const midnightGuardWaitMs = (now: Date): number => {
  const parts = sarajevoClock.formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const minuteOfDay = part("hour") * 60 + part("minute");
  if (minuteOfDay < GUARD_FROM_MINUTE) return 0;
  const msOfDay = (minuteOfDay * 60 + part("second")) * 1000 + now.getMilliseconds();
  return 24 * 60 * 60 * 1000 - msOfDay + RESUME_AFTER_MIDNIGHT_MS;
};

beforeEach(async () => {
  const waitMs = midnightGuardWaitMs(new RealDate());
  if (waitMs === 0) return;
  console.log(`Midnight guard: waiting ${Math.ceil(waitMs / 1000)} s until 00:00:05 ${GUARD_TIMEZONE} before the next test.`);
  await new Promise<void>((resolve) => realSetTimeout(resolve, waitMs));
}, 16 * 60 * 1000);
