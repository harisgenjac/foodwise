// npm run demo:reset: the nightly demo reset (jobs/demoReset.ts) run by hand: wipes all data,
// writes the base and demo seeds again in one transaction and deletes the uploaded files and
// stored reports. Refuses unless DEMO_MODE=true (and DEMO_PASSWORD is set): it empties the whole
// database.
import "dotenv/config";
import pool from "../config/db.js";
import { isDemoMode, runDemoReset } from "../jobs/demoReset.js";

const main = async () => {
  if (!isDemoMode()) {
    console.error("Refusing to run: the demo reset empties the whole database and runs only with DEMO_MODE=true.");
    process.exitCode = 1;
  } else {
    const failed = !(await runDemoReset());
    if (failed) process.exitCode = 1;
  }
  await pool.end();
};

main();
