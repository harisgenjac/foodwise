import type { PoolClient } from "pg";
import pool from "../src/config/db.js";
import { getBalance } from "../src/services/creditService.js";
import { DEMO_ACCOUNTS, createDemoData, demoPasswordFromEnv } from "../src/scripts/demoData.js";
import fs from "node:fs";
import path from "node:path";
import { removeAllFiles, resetDemo } from "../src/jobs/demoReset.js";
import { findDailyJob, runDailyJob } from "../src/jobs/daily.js";
import { envProblems } from "../src/config/env.js";
import { listReportFiles, listStoredFiles, REPORTS_DIR, saveImage } from "../src/services/storage.js";
import { DEMO_PRODUCT_IMAGES } from "../src/utils/productImages.js";

// The demo's images are files of the client's build (client/public/demo/).
const CLIENT_PUBLIC = path.resolve(import.meta.dirname, "../../client/public");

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
      expect(counts.users).toBe(14);
      expect(queuedReportIds).toHaveLength(3);

      const emails = Object.values(DEMO_ACCOUNTS);
      const users = await client.query<{ id: number; email: string; role: string; email_notifications: boolean }>(
        "SELECT users.id, users.email, users.role, users.email_notifications FROM users WHERE users.email = ANY($1)",
        [emails],
      );
      expect(users.rows).toHaveLength(14);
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

      // Ten stores: the independent store, the three branches and six with a profile only (no
      // products, orders or credits).
      const stores = await client.query<{ business_name: string; logo_url: string | null; company_id: number | null }>(
        "SELECT users.business_name, users.logo_url, users.company_id FROM users WHERE users.email = ANY($1) AND users.role = 'STORE' ORDER BY users.id",
        [emails],
      );
      expect(stores.rows.map((row) => row.business_name)).toEqual([
        "Bašta Fresh", "Zrno Market Visoko", "Zrno Market Kakanj", "Zrno Market Zenica", "Pekara Kora", "Mesnica Hrast",
        "Mliječni kutak", "Voćarna Sunčica", "Ribarnica Plavo", "Slastičarna Medena",
      ]);
      const profileOnly = [
        DEMO_ACCOUNTS.pekaraKora, DEMO_ACCOUNTS.mesnicaHrast, DEMO_ACCOUNTS.mlijecniKutak, DEMO_ACCOUNTS.vocarnaSuncica,
        DEMO_ACCOUNTS.ribarnicaPlavo, DEMO_ACCOUNTS.slasticarnaMedena,
      ];
      for (const sql of [
        "SELECT COUNT(*) AS count FROM products JOIN users ON users.id = products.store_id WHERE users.email = ANY($1)",
        "SELECT COUNT(*) AS count FROM orders JOIN users ON users.id = orders.store_id WHERE users.email = ANY($1)",
        "SELECT COUNT(*) AS count FROM credit_transactions JOIN users ON users.id = credit_transactions.user_id WHERE users.email = ANY($1)",
      ]) {
        expect(await count(client, sql, [profileOnly])).toBe(0);
      }

      // Every image is a file of the client's build: the logos (a branch shows its company's) and one
      // photo per product, each used once.
      const logos = await client.query<{ logo_url: string | null }>(
        `SELECT users.logo_url FROM users
         WHERE users.email = ANY($1) AND users.role IN ('STORE', 'RESTAURANT') AND users.company_id IS NULL
         UNION ALL
         SELECT companies.logo_url FROM companies JOIN users ON users.company_id = companies.id WHERE users.email = $2`,
        [emails, DEMO_ACCOUNTS.company],
      );
      expect(logos.rows).toHaveLength(10);
      for (const { logo_url } of logos.rows) {
        expect(logo_url).toMatch(/^\/demo\/logos\/[a-z-]+\.svg$/);
        expect(fs.existsSync(path.join(CLIENT_PUBLIC, logo_url!))).toBe(true);
      }
      expect(stores.rows.filter((row) => row.company_id !== null).every((row) => row.logo_url === null)).toBe(true);
      const images = await client.query<{ image_url: string }>(
        "SELECT products.image_url FROM products JOIN users ON users.id = products.store_id WHERE users.email = ANY($1)",
        [emails],
      );
      expect(images.rows.map((row) => row.image_url).sort()).toEqual(
        DEMO_PRODUCT_IMAGES.map((name) => `/demo/products/${name}.webp`).sort(),
      );
      for (const { image_url } of images.rows) expect(fs.existsSync(path.join(CLIENT_PUBLIC, image_url))).toBe(true);
      const statusCounts = await client.query<{ status: string; count: string }>(
        `SELECT products.status, COUNT(*) AS count FROM products JOIN users ON users.id = products.store_id
         WHERE users.email = ANY($1) GROUP BY products.status ORDER BY products.status::text`,
        [emails],
      );
      expect(statusCounts.rows).toEqual([
        { status: "Available", count: "15" }, { status: "Expired", count: "3" }, { status: "Sold", count: "4" },
      ]);

      // Every branch has offers; no delivery goes from one city to another.
      const branchOffers = await client.query<{ business_name: string; offers: string }>(
        `SELECT users.business_name, COUNT(products.id) AS offers FROM users
         LEFT JOIN products ON products.store_id = users.id AND products.status = 'Available'
         WHERE users.email = ANY($1) GROUP BY users.id, users.business_name ORDER BY users.id`,
        [[DEMO_ACCOUNTS.branchVisoko, DEMO_ACCOUNTS.branchKakanj, DEMO_ACCOUNTS.branchZenica]],
      );
      expect(branchOffers.rows).toEqual([
        { business_name: "Zrno Market Visoko", offers: "4" },
        { business_name: "Zrno Market Kakanj", offers: "1" },
        { business_name: "Zrno Market Zenica", offers: "2" },
      ]);
      const deliveries = await client.query<{ store: string; restaurant: string; store_city: number; restaurant_city: number }>(
        `SELECT stores.business_name AS store, restaurants.business_name AS restaurant, stores.city_id AS store_city,
                restaurants.city_id AS restaurant_city
         FROM orders
         JOIN users AS stores ON stores.id = orders.store_id
         JOIN users AS restaurants ON restaurants.id = orders.restaurant_id
         WHERE orders.fulfilment_method = 'DELIVERY' AND stores.email = ANY($1)
         ORDER BY orders.id`,
        [emails],
      );
      expect(deliveries.rows.map((row) => [row.store, row.restaurant])).toEqual([
        ["Bašta Fresh", "Restoran Ukus"],
        ["Bašta Fresh", "Restoran Ukus"],
        ["Zrno Market Visoko", "Bistro Lipa"],
      ]);
      expect(deliveries.rows.every((row) => row.store_city === row.restaurant_city)).toBe(true);

      // Written again, the demo replaces itself with the same data.
      const snapshot = async () =>
        (
          await client.query(
            `SELECT users.email, users.business_name, users.logo_url, products.name, products.status, products.image_url
             FROM users LEFT JOIN products ON products.store_id = users.id
             WHERE users.email = ANY($1) ORDER BY users.email, products.name`,
            [emails],
          )
        ).rows;
      const before = await snapshot();
      const again = await createDemoData(client, "not-a-real-hash");
      expect(again.counts).toEqual(counts);
      expect(await snapshot()).toEqual(before);
      expect(await count(client, "SELECT COUNT(*) AS count FROM users WHERE users.email = ANY($1)", [emails])).toBe(14);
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

  it("never runs without DEMO_MODE=true", async () => {
    const job = findDailyJob("demo-reset")!;
    for (const value of ["", "false", "1", "TRUE"]) {
      vi.stubEnv("DEMO_MODE", value);
      vi.stubEnv("DEMO_PASSWORD", "long-enough");
      expect(await runDailyJob(job, { force: true })).toBe("disabled");
      await expect(resetDemo()).rejects.toThrow(/DEMO_MODE=true/);
    }
  });

  it("refuses to start in demo mode without DEMO_PASSWORD", () => {
    expect(envProblems({ DATABASE_URL: "postgres://x", JWT_SECRET: "s", DEMO_MODE: "true", DEMO_PASSWORD: "" })).toEqual([
      expect.stringMatching(/^DEMO_PASSWORD is missing or not valid/),
    ]);
  });

  it("is the daily job at 03:00 in the app time zone in demo mode", () => {
    vi.stubEnv("DEMO_MODE", "true");
    const job = findDailyJob("demo-reset")!;
    expect(job.at).toBe("03:00");
    expect(job.enabled!()).toBe(true);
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
