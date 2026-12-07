// The release step of a deploy, run by the production start script before the server
// (`npm run start:prod`: `node dist/scripts/release.js && node dist/server.js`). Render's free plan
// has no pre-deploy command, so it runs at every start; every step is idempotent:
// 1. the migrations (`up`; node-pg-migrate takes its own advisory lock and skips the ones that ran),
// 2. the base seed (the reference data, safe to run again),
// 3. on the public demo site (DEMO_MODE=true) only, the first demo seed, when the database has no
//    users yet (a fresh database). Later the nightly demo reset keeps the demo.
// Steps 2 and 3 run under an advisory lock, so two instances starting together seed once.
// A failure exits with 1: the server does not start and Render keeps the previous version live.
import "dotenv/config";
import path from "path";
import { runner } from "node-pg-migrate";
import pool, { connectWithRetry } from "../config/db.js";
import { seedReferenceData } from "./referenceData.js";
import { createDemoData, demoPasswordFromEnv, generateDemoReports } from "./demoData.js";
import { hashPassword } from "../utils/accounts.js";
import { isDemoMode } from "../utils/demo.js";
import { inTransaction } from "../utils/transaction.js";
import { validateEnv } from "../config/env.js";
import { recordDemoSeeded } from "../jobs/jobRuns.js";

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, "../../migrations");
// Any fixed number: the lock key of the release's seed steps.
const RELEASE_LOCK_KEY = 7_105_310;

const log = (message: string) => console.log(`[release] ${message}`);

const migrate = async () => {
  const ran = await runner({
    databaseUrl: process.env.DATABASE_URL!,
    dir: MIGRATIONS_DIR,
    direction: "up",
    migrationsTable: "pgmigrations",
    count: Infinity,
    log: () => {},
  });
  log(ran.length === 0 ? "Migrations: none pending." : `Migrations: ran ${ran.map((m) => m.name).join(", ")}.`);
};

const seed = async () => {
  const client = await connectWithRetry();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [RELEASE_LOCK_KEY]);
    try {
      const counts = await inTransaction((tx) => seedReferenceData(tx));
      log(`Base seed: ${counts.cities} cities, ${counts.plans} plans, ${counts.topupPackages} top-up packages.`);

      if (!isDemoMode()) return;
      const users = await client.query<{ count: string }>("SELECT COUNT(*) AS count FROM users");
      if (Number(users.rows[0]!.count) > 0) {
        log("Demo seed: skipped, the database already has users (the nightly reset keeps the demo).");
        return;
      }
      const passwordHash = await hashPassword(demoPasswordFromEnv());
      const { counts: demo, queuedReportIds } = await inTransaction((tx) => createDemoData(tx, passwordHash));
      await generateDemoReports(queuedReportIds);
      // The demo is fresh: today's nightly reset need not catch up on it.
      await recordDemoSeeded();
      log(`Demo seed: ${demo.users} accounts, ${demo.products} products, ${demo.orders} orders.`);
    } finally {
      await client.query("SELECT pg_advisory_unlock($1)", [RELEASE_LOCK_KEY]);
    }
  } finally {
    client.release();
  }
};

const main = async () => {
  const started = Date.now();
  try {
    validateEnv();
    await migrate();
    await seed();
    log(`Done in ${Date.now() - started} ms.`);
  } catch (error) {
    console.error("[release] Failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

void main();
