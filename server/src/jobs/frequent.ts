import type { EmailConfig } from "../email/config.js";
import { createEmailWorker, EMAIL_POLL_INTERVAL_MS, nextEmailAttemptAt } from "../email/queue.js";
import { autoRejectOrders, nextAutoRejectAt } from "./autoRejectOrders.js";
import { retryCourierRatings } from "../services/courierRatings.js";
import { cleanupReportRequests } from "./reportRequests.js";
import { isActive, onWake } from "./activity.js";
import { advanceDemoDeliveries, DEMO_COURIER_INTERVAL_MS, demoCourierEnabled } from "./demoCourier.js";

// The frequent background work, which runs only while the site is in use (jobs/activity.ts), so an
// idle site never queries the database and Neon can suspend:
// - automatic rejection: every minute; while idle a timer still fires at the next answer deadline
//   (known from the last run), so an order is rejected on time and its notifications go out;
// - the email queue: every 5 seconds; while idle a timer fires at the next retry, and every job run
//   kicks it once (kickEmailWorker), so emails a job created are sent at once;
// - courier rating retries: every 10 minutes; report cleanup: every hour (and daily at 04:00);
// - the demo courier (jobs/demoCourier.ts, only with DEMO_MODE=true and the mock): every 30 seconds.
// Every task also runs at startup (the catch-up) and the moment the site wakes up after being idle.
// A task never runs twice at once; failures are logged and the next run tries again.

interface Task {
  name: string;
  everyMs: number;
  // One run; returns when the task needs to run next even if the site is idle (a deadline), or null.
  run: () => Promise<Date | null>;
  lastRunAt: number;
  running: boolean;
  timer: NodeJS.Timeout | null;
}

// setTimeout's limit (about 24.8 days).
const MAX_TIMEOUT_MS = 2 ** 31 - 1;
// How often the loop checks whether a task is due (the shortest interval: the email queue).
const LOOP_MS = EMAIL_POLL_INTERVAL_MS;

const tasks = new Map<string, Task>();

const runTask = async (task: Task) => {
  if (task.running) return;
  task.running = true;
  task.lastRunAt = Date.now();
  try {
    const next = await task.run();
    schedule(task, next);
  } catch (error) {
    console.error(`[jobs] ${task.name} failed:`, error instanceof Error ? error.message : error);
  } finally {
    task.running = false;
  }
};

// A timer for the task's next deadline, replacing the previous one.
function schedule(task: Task, at: Date | null) {
  if (task.timer) clearTimeout(task.timer);
  task.timer = null;
  if (!at) return;
  const delay = Math.min(Math.max(at.getTime() - Date.now(), 0) + 1_000, MAX_TIMEOUT_MS);
  task.timer = setTimeout(() => {
    task.timer = null;
    void runTask(task);
  }, delay);
  task.timer.unref();
}

const addTask = (name: string, everyMs: number, run: () => Promise<Date | null>) => {
  tasks.set(name, { name, everyMs, run, lastRunAt: 0, running: false, timer: null });
};

// Runs the email queue once now (e.g. after a daily job created notifications with emails).
export const kickEmailWorker = () => {
  const task = tasks.get("email-queue");
  if (task) void runTask(task);
};

// From server.ts only.
export const startFrequentJobs = (emailConfig: EmailConfig) => {
  const emailWorker = createEmailWorker(emailConfig);

  addTask("auto-reject", 60_000, async () => {
    const rejected = await autoRejectOrders();
    if (rejected > 0) {
      console.log(`[jobs] auto-reject: ${rejected} orders the store did not answer in time were rejected.`);
      kickEmailWorker();
    }
    return nextAutoRejectAt();
  });
  addTask("email-queue", EMAIL_POLL_INTERVAL_MS, async () => {
    await emailWorker.tick();
    return nextEmailAttemptAt();
  });
  addTask("courier-ratings", 10 * 60_000, async () => {
    const sent = await retryCourierRatings();
    if (sent > 0) console.log(`[jobs] courier-ratings: ${sent} ratings sent to the delivery provider.`);
    return null;
  });
  addTask("report-cleanup", 60 * 60_000, async () => {
    const result = await cleanupReportRequests();
    if (result.expired + result.failed + result.orphansRemoved > 0) {
      console.log(
        `[jobs] report-cleanup: ${result.expired} expired, ${result.failed} stale marked failed, ${result.orphansRemoved} unused files removed.`,
      );
    }
    return null;
  });

  // Only on the public demo site (DEMO_MODE=true with the mock): no deadline timer while idle.
  if (demoCourierEnabled()) {
    addTask("demo-courier", DEMO_COURIER_INTERVAL_MS, async () => {
      const steps = await advanceDemoDeliveries();
      if (steps > 0) {
        console.log(`[jobs] demo-courier: ${steps} courier steps applied.`);
        kickEmailWorker();
      }
      return null;
    });
  }

  const runAll = () => {
    for (const task of tasks.values()) void runTask(task);
  };
  runAll();
  onWake(runAll);
  const loop = setInterval(() => {
    if (!isActive()) return;
    const now = Date.now();
    for (const task of tasks.values()) {
      if (now - task.lastRunAt >= task.everyMs) void runTask(task);
    }
  }, LOOP_MS);
  loop.unref();
};
