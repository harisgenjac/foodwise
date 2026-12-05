// npm run seed:demo: writes the demo (demoData.ts: the demo accounts with products, orders in every
// status, credits, reports and notifications, all relative to now) into DATABASE_URL. An earlier
// demo is removed first and other accounts are left alone, so it is safe to run again. Needs the
// reference data (npm run seed:base) and DEMO_PASSWORD, the password of every demo account.
import "dotenv/config";
import pool from "../config/db.js";
import { hashPassword } from "../utils/accounts.js";
import { inTransaction } from "../utils/transaction.js";
import { createDemoData, demoPasswordFromEnv, generateDemoReports } from "./demoData.js";

const main = async () => {
  try {
    const passwordHash = await hashPassword(demoPasswordFromEnv());
    const { counts, queuedReportIds } = await inTransaction((client) => createDemoData(client, passwordHash));
    await generateDemoReports(queuedReportIds);
    console.log(
      `Demo seed: ${counts.users} accounts, ${counts.products} products, ${counts.orders} orders, ` +
        `${counts.creditRequests} credit requests, ${counts.creditTransactions} credit transactions, ` +
        `${counts.reportRequests} reports, ${counts.notifications + queuedReportIds.length} notifications.`,
    );
  } catch (error) {
    console.error("Demo seed failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

main();
