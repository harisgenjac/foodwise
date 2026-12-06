import cron from "node-cron";
import type { PoolClient } from "pg";
import pool from "../src/config/db.js";
import { getBalance } from "../src/services/creditService.js";
import { DEMO_ACCOUNTS, createDemoData, demoPasswordFromEnv } from "../src/scripts/demoData.js";
import fs from "node:fs";
import path from "node:path";
import { removeAllFiles, resetDemo, startDemoResetJob } from "../src/jobs/demoReset.js";
import { listReportFiles, listStoredFiles, REPORTS_DIR, saveImage } from "../src/services/storage.js";

// The demo is written in a transaction that is always rolled back, so it never stays in the test
// database (and no other test depends on it).
const inRolledBackTransaction = async (fn: (client: PoolClient) => Promise<void>) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await fn(client);
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
};

const count = async (client: PoolClient, sql: string, values: unknown[] = []) =>
  Number((await client.query<{ count: string }>(sql, values)).rows[0]!.count);

describe("demo seed", () => {
  it("writes the demo accounts with data that follows the app's rules", async () => {
    await inRolledBackTransaction(async (client) => {
      const { counts, queuedReportIds } = await createDemoData(client, "not-a-real-hash");
      expect(counts.users).toBe(8);
      expect(queuedReportIds).toHaveLength(3);

      const emails = Object.values(DEMO_ACCOUNTS);
      const users = await client.query<{ id: number; email: string; role: string; email_notifications: boolean }>(
        "SELECT users.id, users.email, users.role, users.email_notifications FROM users WHERE users.email = ANY($1)",
        [emails],
      );
      expect(users.rows).toHaveLength(8);
      expect(users.rows.every((user) => user.email_notifications === false)).toBe(true);

      // Every order status, both fulfilment methods.
      const statuses = await client.query<{ status: string }>(
        `SELECT DISTINCT orders.status FROM orders JOIN users ON users.id = orders.store_id WHERE users.email = ANY($1)`,
        [emails],
      );
      expect(statuses.rows.map((row) => row.status).sort()).toEqual(
        ["Cancelled", "Completed", "Confirmed", "InDelivery", "Pending", "Rejected"],
      );
      expect(await count(client, "SELECT COUNT(*) AS count FROM orders WHERE orders.prepared_at IS NOT NULL AND orders.status = 'Confirmed'")).toBeGreaterThan(0);
      // Every delivery order has its mock delivery.
      expect(
        await count(
          client,
          `SELECT COUNT(*) AS count FROM orders LEFT JOIN deliveries ON deliveries.order_id = orders.id
           WHERE orders.fulfilment_method = 'DELIVERY' AND deliveries.id IS NULL`,
        ),
      ).toBe(0);

      // Every product was charged exactly one credit, and no store is below zero.
      const uncharged = await count(
        client,
        `SELECT COUNT(*) AS count FROM products
         JOIN users ON users.id = products.store_id
         WHERE users.email = ANY($1) AND (
           SELECT COUNT(*) FROM credit_transactions
           WHERE credit_transactions.type = 'PRODUCT_CHARGE' AND credit_transactions.related_entity_id = products.id
         ) <> 1`,
        [emails],
      );
      expect(uncharged).toBe(0);
      for (const user of users.rows.filter((row) => row.role === "STORE")) {
        const balance = await getBalance(client, user.id);
        expect(balance.available).toBeGreaterThanOrEqual(0);
      }

      // Written again, the demo replaces itself.
      const again = await createDemoData(client, "not-a-real-hash");
      expect(again.counts).toEqual(counts);
      expect(await count(client, "SELECT COUNT(*) AS count FROM users WHERE users.email = ANY($1)", [emails])).toBe(8);
    });
  });

  it("needs a valid DEMO_PASSWORD", () => {
    const saved = process.env.DEMO_PASSWORD;
    try {
      delete process.env.DEMO_PASSWORD;
      expect(() => demoPasswordFromEnv()).toThrow(/DEMO_PASSWORD/);
      process.env.DEMO_PASSWORD = "short";
      expect(() => demoPasswordFromEnv()).toThrow(/DEMO_PASSWORD/);
      process.env.DEMO_PASSWORD = "long-enough";
      expect(demoPasswordFromEnv()).toBe("long-enough");
    } finally {
      if (saved === undefined) delete process.env.DEMO_PASSWORD;
      else process.env.DEMO_PASSWORD = saved;
    }
  });
});

describe("demo reset", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("never runs or schedules without DEMO_MODE=true", async () => {
    const schedule = vi.spyOn(cron, "schedule");
    for (const value of ["", "false", "1", "TRUE"]) {
      vi.stubEnv("DEMO_MODE", value);
      vi.stubEnv("DEMO_PASSWORD", "long-enough");
      startDemoResetJob();
      await expect(resetDemo()).rejects.toThrow(/DEMO_MODE=true/);
    }
    expect(schedule).not.toHaveBeenCalled();
  });

  it("refuses to start in demo mode without DEMO_PASSWORD", () => {
    const schedule = vi.spyOn(cron, "schedule");
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("DEMO_PASSWORD", "");
    expect(() => startDemoResetJob()).toThrow(/DEMO_PASSWORD/);
    expect(schedule).not.toHaveBeenCalled();
  });

  it("schedules the reset at 03:00 in the app time zone in demo mode", () => {
    const schedule = vi.spyOn(cron, "schedule").mockReturnValue({} as ReturnType<typeof cron.schedule>);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("DEMO_PASSWORD", "long-enough");
    startDemoResetJob();
    expect(schedule).toHaveBeenCalledWith("0 3 * * *", expect.any(Function), { timezone: "Europe/Sarajevo" });
  });
});

describe("demo reset files", () => {
  it("removes every uploaded logo, product image and stored report", async () => {
    const png = { buffer: Buffer.from("not really a png"), mimetype: "image/png" };
    await saveImage("logos", png, "1-");
    await saveImage("products", png, "1-");
    await fs.promises.writeFile(path.join(REPORTS_DIR, "1-demo.csv"), "a,b");
    expect(await removeAllFiles()).toBeGreaterThanOrEqual(3);
    expect(await listStoredFiles("logos")).toEqual([]);
    expect(await listStoredFiles("products")).toEqual([]);
    expect(await listReportFiles()).toEqual([]);
  });
});
