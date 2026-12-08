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

  it("survives the database dropping a checked-out connection between two queries", async () => {
    const client = await pool.connect();
    const pid = (await client.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0]!.pid;
    await pool.query("SELECT pg_terminate_backend($1)", [pid]);
    // Without a listener on the checked-out connection its 'error' event would crash the process.
    await new Promise((resolve) => setTimeout(resolve, 200));
    const failed = await client.query("SELECT 1").then(
      () => null,
      (error: unknown) => error,
    );
    client.release(failed as Error);
    // "Client has encountered a connection error and is not queryable" (or the termination itself).
    expect(failed).toBeInstanceOf(Error);
    const result = await pool.query<{ ok: number }>("SELECT 1 AS ok");
    expect(result.rows[0]!.ok).toBe(1);
  });

  it("backs up the quantity and price rules with CHECK constraints", async () => {
    const result = await pool.query<{ conname: string }>(
      `SELECT pg_constraint.conname FROM pg_constraint
       WHERE pg_constraint.contype = 'c' AND pg_constraint.conname = ANY($1::text[])`,
      [["products_quantity_check", "products_discounted_price_check", "order_items_ordered_quantity_check", "order_items_unit_price_check"]],
    );
    expect(result.rows.map((row) => row.conname).sort()).toEqual([
      "order_items_ordered_quantity_check",
      "order_items_unit_price_check",
      "products_discounted_price_check",
      "products_quantity_check",
    ]);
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
