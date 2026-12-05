// npm run seed:base: writes the reference data (referenceData.ts: cities, credit plans, top-up
// packages) into DATABASE_URL. Every environment runs it once after `migrate up`, production
// included; it never touches other data and is safe to run again.
import "dotenv/config";
import pool from "../config/db.js";
import { seedReferenceData } from "./referenceData.js";

const main = async () => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const counts = await seedReferenceData(client);
    await client.query("COMMIT");
    console.log(`Base seed: ${counts.cities} cities, ${counts.plans} plans, ${counts.topupPackages} top-up packages.`);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Base seed failed:", error);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
};

main();
