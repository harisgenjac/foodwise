// npm run demo:reset: the nightly demo reset (jobs/demoReset.ts) run by hand: wipes all data,
// writes the base and demo seeds again in one transaction and deletes the uploaded files and
// stored reports. Refuses unless DEMO_MODE=true (and DEMO_PASSWORD is set): it empties the whole
// database. Runs through the daily job runner (forced), so job_runs records it as today's reset.
import "dotenv/config";
import pool from "../config/db.js";
import { isDemoMode } from "../jobs/demoReset.js";
import { findDailyJob, runDailyJob } from "../jobs/daily.js";

const main = async () => {
  if (!isDemoMode()) {
    console.error("Refusing to run: the demo reset empties the whole database and runs only with DEMO_MODE=true.");
    process.exitCode = 1;
  } else {
    const status = await runDailyJob(findDailyJob("demo-reset")!, { source: "manual", force: true });
    if (status !== "ran") {
      console.error(`Demo reset did not run: ${status}.`);
      process.exitCode = 1;
    }
  }
  await pool.end();
};

main();
