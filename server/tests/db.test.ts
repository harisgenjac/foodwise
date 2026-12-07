import pool, { isConnectionError } from "../src/config/db.js";

// The pool survives the database dropping its connections (Neon suspending its compute, a restart):
// the dropped idle connections leave the pool without crashing the process, and the next query
// opens a new one.
describe("the database pool", () => {
  it("every session runs in the app time zone", async () => {
    const result = await pool.query<{ timezone: string }>("SELECT current_setting('TimeZone') AS timezone");
    expect(result.rows[0]!.timezone).toBe("Europe/Sarajevo");
  });

  it("keeps working after the database closed its idle connections", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    // A few connections in the pool, then idle.
    await Promise.all([1, 2, 3].map(() => pool.query("SELECT pg_sleep(0.05)")));
    const killer = await pool.connect();
    try {
      await killer.query(
        `SELECT pg_terminate_backend(pg_stat_activity.pid) FROM pg_stat_activity
         WHERE pg_stat_activity.datname = current_database() AND pg_stat_activity.pid <> pg_backend_pid()
           AND pg_stat_activity.state = 'idle' AND pg_stat_activity.application_name = ''`,
      );
    } finally {
      killer.release();
    }
    await vi.waitFor(() => expect(consoleError).toHaveBeenCalledWith(expect.stringMatching(/^Database: an idle connection was closed/)));
    const result = await pool.query<{ ok: number }>("SELECT 1 AS ok");
    expect(result.rows[0]!.ok).toBe(1);
    consoleError.mockRestore();
  });

  it("tells connection errors (safe to retry) from query errors", () => {
    expect(isConnectionError(Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }))).toBe(true);
    expect(isConnectionError(Object.assign(new Error("terminating connection"), { code: "57P01" }))).toBe(true);
    expect(isConnectionError(new Error("Connection terminated unexpectedly"))).toBe(true);
    expect(isConnectionError(new Error("timeout exceeded when trying to connect"))).toBe(true);
    expect(isConnectionError(Object.assign(new Error("duplicate key"), { code: "23505" }))).toBe(false);
    expect(isConnectionError("nope")).toBe(false);
  });
});
