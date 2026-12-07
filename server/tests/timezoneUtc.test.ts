import request from "supertest";
import app from "../src/app.js";
import pool from "../src/config/db.js";
import { wallTimeToDate } from "../src/utils/dates.js";
import { cleanupUsers, registerAndLogin, userId } from "./helpers.js";

// On a UTC host (Render, most hosts) the times of `timestamp without time zone` columns must not
// move: they hold the wall time in Europe/Sarajevo and are read in it (config/db.ts), whatever the
// process's TZ. Every test here runs with the process in UTC (Node applies a change of
// process.env.TZ at once); the other test files run in Europe/Sarajevo.
const EMAIL = "tz.restaurant@test.ba";
let savedTz: string | undefined;

beforeAll(() => {
  savedTz = process.env.TZ;
  process.env.TZ = "UTC";
});

afterAll(async () => {
  process.env.TZ = savedTz;
  await cleanupUsers([EMAIL]);
});

it("the process really runs in UTC here", () => {
  expect(new Date("2026-12-07T12:00:00Z").getHours()).toBe(12);
  expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(0);
});

describe("wallTimeToDate", () => {
  it.each([
    ["2026-12-07 14:30:00", "2026-12-07T13:30:00.000Z"], // winter, UTC+1
    ["2026-07-01 14:30:00", "2026-07-01T12:30:00.000Z"], // summer, UTC+2
    ["2026-12-07 00:00:00", "2026-12-06T23:00:00.000Z"], // midnight: the UTC date is the day before
    ["2026-12-07 14:30:00.123456", "2026-12-07T13:30:00.123Z"],
    ["2026-03-29 01:59:59", "2026-03-29T00:59:59.000Z"], // just before the spring change
    ["2026-03-29 03:00:00", "2026-03-29T01:00:00.000Z"], // just after it
    ["2026-03-29 02:30:00", "2026-03-29T01:30:00.000Z"], // in the gap: as PostgreSQL, 03:30 summer time
    ["2026-10-25 02:30:00", "2026-10-25T01:30:00.000Z"], // the repeated hour: as PostgreSQL, standard time
  ])("reads %s as %s", (value, iso) => {
    expect((wallTimeToDate(value, "Europe/Sarajevo") as Date).toISOString()).toBe(iso);
  });

  it("returns anything that is not a plain timestamp unchanged", () => {
    expect(wallTimeToDate("infinity", "Europe/Sarajevo")).toBe("infinity");
  });
});

describe("the database", () => {
  it("reads timestamp columns as Sarajevo wall time, like PostgreSQL itself", async () => {
    const result = await pool.query<{ local: Date; zoned: Date }>(
      `SELECT '2026-12-07 14:30:00'::timestamp AS local,
              '2026-12-07 14:30:00'::timestamp AT TIME ZONE 'Europe/Sarajevo' AS zoned`,
    );
    expect(result.rows[0]!.local.toISOString()).toBe("2026-12-07T13:30:00.000Z");
    expect(result.rows[0]!.local.getTime()).toBe(result.rows[0]!.zoned.getTime());
  });

  it("LOCALTIMESTAMP is now", async () => {
    const before = Date.now();
    const result = await pool.query<{ now: Date }>("SELECT LOCALTIMESTAMP AS now");
    expect(Math.abs(result.rows[0]!.now.getTime() - before)).toBeLessThan(5_000);
  });
});

describe("the API", () => {
  it("returns a notification's time unchanged on a UTC host", async () => {
    const agent = await registerAndLogin(EMAIL, "RESTAURANT");
    await pool.query(
      `INSERT INTO notifications (user_id, type, message, created_at)
       VALUES ($1, NULL, 'Test.', '2026-12-07 14:30:00')`,
      [await userId(EMAIL)],
    );
    const response = await agent.get("/api/notifications");
    expect(response.status).toBe(200);
    const notification = response.body.notifications.find((n: { message: string }) => n.message === "Test.");
    expect(notification.created_at).toBe("2026-12-07T13:30:00.000Z");
  });

  it("returns /healthz", async () => {
    expect((await request(app).get("/healthz")).status).toBe(200);
  });
});
