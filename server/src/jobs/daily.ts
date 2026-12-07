import cron from "node-cron";
import pool, { isConnectionError } from "../config/db.js";
import { APP_TIMEZONE, timeInAppTimezone, todayInAppTimezone } from "../utils/dates.js";
import { isDemoMode } from "../utils/demo.js";
import { expireProducts } from "./expireProducts.js";
import { cancelMissedPickups } from "./cancelMissedPickups.js";
import { runCreditRenewals } from "./creditRenewals.js";
import { resetDemo } from "./demoReset.js";
import { removeUnusedProductImages } from "./cleanupUploads.js";
import { cleanupReportRequests } from "./reportRequests.js";
import { sendReminders } from "./notificationReminders.js";
import { claimRun, finishRun, tryLockJob, unlockJob } from "./jobRuns.js";

// The daily jobs. Each runs once per business day (Europe/Sarajevo), at or after its time:
// - on a tick every 5 minutes (and at startup), whenever today's run has not happened yet, so a run
//   missed while the server slept or restarted catches up late, never early;
// - from POST /internal/jobs/:name (GitHub Actions as a backup trigger, see routes/internal.routes.ts).
// Today's run is recorded in job_runs (claimed under an advisory lock, so two servers or a tick and
// a trigger never run it twice) and in memory: once every due job is done today, a tick never
// queries the database, so an idle site lets Neon suspend. Every job is idempotent anyway: each
// works from conditions (e.g. products past their expiry date), so a late run does the same work.

export interface DailyJob {
  name: string;
  // HH:MM in APP_TIMEZONE; multiples of 5 minutes, so the 5-minute tick starts them on time.
  at: string;
  // One line for the log: what the run did.
  run: () => Promise<string>;
  // False: the job does not exist here (the demo reset outside DEMO_MODE).
  enabled?: () => boolean;
}

export const DAILY_JOBS: readonly DailyJob[] = [
  {
    name: "expire-products",
    at: "00:00",
    run: async () => `${await expireProducts()} products expired.`,
  },
  {
    name: "missed-pickups",
    at: "00:00",
    run: async () => `${await cancelMissedPickups()} missed pickups cancelled.`,
  },
  {
    name: "credit-renewals",
    at: "00:10",
    run: async () => {
      const { created, expired } = await runCreditRenewals();
      return `${created} renewal requests created, ${expired} requests expired.`;
    },
  },
  {
    // After the midnight jobs, before the upload cleanup.
    name: "demo-reset",
    at: "03:00",
    enabled: isDemoMode,
    run: async () => {
      const result = await resetDemo();
      return `${result.products} products, ${result.orders} orders, ${result.notifications} notifications, ${result.filesRemoved} files removed.`;
    },
  },
  {
    name: "upload-cleanup",
    at: "03:30",
    run: async () => `${await removeUnusedProductImages()} unused uploads removed.`,
  },
  {
    name: "report-cleanup",
    at: "04:00",
    run: async () => {
      const result = await cleanupReportRequests();
      return `${result.expired} expired, ${result.failed} stale marked failed, ${result.orphansRemoved} unused files removed.`;
    },
  },
  {
    // Never before 07:00: a reminder at night would wake people.
    name: "reminders",
    at: "07:00",
    run: async () => {
      const { expiringSoon, pickupToday } = await sendReminders();
      return `${expiringSoon} expiring-soon and ${pickupToday} pickup-today reminders.`;
    },
  },
];

export const findDailyJob = (name: string) => DAILY_JOBS.find((job) => job.name === name);

export type DailyRunStatus = "ran" | "already-done" | "not-due" | "busy" | "failed" | "disabled";
export type RunSource = "startup" | "schedule" | "trigger" | "manual";

// After a failed run the tick tries again this much later (the trigger may try at once).
const RETRY_AFTER_FAILURE_MS = 15 * 60 * 1000;

// What this process knows without asking the database: the business day each job last finished,
// and when a failed job may be tried again.
const doneOn = new Map<string, string>();
const retryAt = new Map<string, number>();
// A job running in this process right now.
const runningHere = new Set<string>();

// Called after every run that did something (e.g. emails to send); set by server.ts.
let afterRun: () => void = () => {};
export const setAfterDailyRun = (callback: () => void) => {
  afterRun = callback;
};

export const isDue = (job: DailyJob, now: Date) => timeInAppTimezone(now) >= job.at;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

// Runs today's run of `job` if it is due and not done yet. `force` (the demo reset by hand) runs it
// even when it already ran today, but never before its time unless forced. One log line per run.
export const runDailyJob = async (
  job: DailyJob,
  { now = new Date(), source = "schedule", force = false }: { now?: Date; source?: RunSource; force?: boolean } = {},
): Promise<DailyRunStatus> => {
  if (job.enabled && !job.enabled()) return "disabled";
  const today = todayInAppTimezone(now);
  if (!force) {
    if (doneOn.get(job.name) === today) return "already-done";
    if (!isDue(job, now)) return "not-due";
  }
  if (runningHere.has(job.name)) return "busy";
  runningHere.add(job.name);
  const started = Date.now();
  let client;
  let broken: Error | undefined;
  try {
    client = await pool.connect();
    if (!(await tryLockJob(client, job.name))) return "busy";
    try {
      if (!(await claimRun(client, job.name, today, force))) {
        doneOn.set(job.name, today);
        return "already-done";
      }
      try {
        const summary = await job.run();
        await finishRun(client, job.name, today, null);
        doneOn.set(job.name, today);
        retryAt.delete(job.name);
        console.log(`[jobs] ${job.name} (${source}) done in ${Date.now() - started} ms: ${summary}`);
        afterRun();
        return "ran";
      } catch (error) {
        await finishRun(client, job.name, today, errorText(error).slice(0, 1000)).catch(() => {});
        throw error;
      }
    } finally {
      await unlockJob(client, job.name).catch(() => {});
    }
  } catch (error) {
    if (isConnectionError(error)) broken = error as Error;
    retryAt.set(job.name, Date.now() + RETRY_AFTER_FAILURE_MS);
    console.error(`[jobs] ${job.name} (${source}) failed after ${Date.now() - started} ms: ${errorText(error)}`);
    return "failed";
  } finally {
    client?.release(broken);
    runningHere.delete(job.name);
  }
};

// One pass over the daily jobs, in order (the midnight jobs before the demo reset, and so on). A job
// that is done today, not due yet or waiting after a failure costs no query.
export const tickDailyJobs = async (now = new Date(), source: RunSource = "schedule") => {
  const today = todayInAppTimezone(now);
  const results: Record<string, DailyRunStatus> = {};
  for (const job of DAILY_JOBS) {
    if (job.enabled && !job.enabled()) continue;
    if (doneOn.get(job.name) === today || !isDue(job, now)) continue;
    if ((retryAt.get(job.name) ?? 0) > Date.now()) continue;
    results[job.name] = await runDailyJob(job, { now, source });
  }
  return results;
};

// From server.ts only: a pass at startup (the catch-up), then every 5 minutes.
export const startDailyJobs = () => {
  const tick = (source: RunSource) => () => {
    void tickDailyJobs(new Date(), source).catch((error) => console.error("[jobs] Daily tick failed:", error));
  };
  tick("startup")();
  cron.schedule("*/5 * * * *", tick("schedule"), { timezone: APP_TIMEZONE });
};

// Tests only: forget what this process knows.
export const resetDailyJobsForTests = () => {
  doneOn.clear();
  retryAt.clear();
  runningHere.clear();
};
