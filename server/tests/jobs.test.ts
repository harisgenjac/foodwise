import pool from "../src/config/db.js";
import {
  DAILY_JOBS,
  findDailyJob,
  resetDailyJobsForTests,
  runDailyJob,
  tickDailyJobs,
  type DailyJob,
} from "../src/jobs/daily.js";
import { expireProducts } from "../src/jobs/expireProducts.js";
import { sendReminders } from "../src/jobs/notificationReminders.js";

// The daily job runner (jobs/daily.ts) against the real job_runs table. The jobs' own queries are
// covered in their tests (notifications, credit requests, orders); here they are spies, so a run
// changes no data. Every run uses a fixed day in 2030, which no other test touches.
vi.mock("../src/jobs/expireProducts.js", () => ({ expireProducts: vi.fn(async () => 0) }));
vi.mock("../src/jobs/cancelMissedPickups.js", () => ({ cancelMissedPickups: vi.fn(async () => 0) }));
vi.mock("../src/jobs/creditRenewals.js", () => ({ runCreditRenewals: vi.fn(async () => ({ created: 0, expired: 0 })) }));
vi.mock("../src/jobs/cleanupUploads.js", () => ({ removeUnusedProductImages: vi.fn(async () => 0) }));
vi.mock("../src/jobs/reportRequests.js", () => ({
  cleanupReportRequests: vi.fn(async () => ({ expired: 0, failed: 0, orphansRemoved: 0 })),
}));
vi.mock("../src/jobs/notificationReminders.js", () => ({
  sendReminders: vi.fn(async () => ({ expiringSoon: 0, pickupToday: 0 })),
}));

const DAY = "2030-01-15";
// A moment on DAY at a Sarajevo wall time (January: UTC+1).
const at = (hhmm: string) => new Date(`${DAY}T${hhmm}:00+01:00`);

const runRow = async (job: string) =>
  (await pool.query("SELECT job_runs.status, job_runs.error FROM job_runs WHERE job_runs.job = $1 AND job_runs.run_date = $2", [job, DAY]))
    .rows[0];

const testJob = (overrides: Partial<DailyJob> = {}): DailyJob => ({
  name: "test-job",
  at: "07:00",
  run: vi.fn(async () => "did it."),
  ...overrides,
});

let consoleLog: ReturnType<typeof vi.spyOn>;
let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  resetDailyJobsForTests();
  await pool.query("DELETE FROM job_runs WHERE job_runs.run_date = $1", [DAY]);
  consoleLog = vi.spyOn(console, "log").mockImplementation(() => {});
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await pool.query("DELETE FROM job_runs WHERE job_runs.run_date = $1", [DAY]);
});

describe("a daily job", () => {
  it("runs once a day, records it, and logs one line", async () => {
    const job = testJob();
    expect(await runDailyJob(job, { now: at("07:00") })).toBe("ran");
    expect(job.run).toHaveBeenCalledTimes(1);
    expect(await runRow("test-job")).toEqual({ status: "done", error: null });
    expect(consoleLog).toHaveBeenCalledWith(expect.stringMatching(/^\[jobs\] test-job \(schedule\) done in \d+ ms: did it\.$/));

    // Later the same day: nothing to do, and this process knows it without asking the database.
    const connect = vi.spyOn(pool, "connect");
    const query = vi.spyOn(pool, "query");
    expect(await runDailyJob(job, { now: at("15:00") })).toBe("already-done");
    expect(connect).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
    expect(job.run).toHaveBeenCalledTimes(1);
  });

  it("after a restart, finds today's run in job_runs and does not run it again", async () => {
    const job = testJob();
    await runDailyJob(job, { now: at("07:05") });
    resetDailyJobsForTests();
    expect(await runDailyJob(job, { now: at("09:00") })).toBe("already-done");
    expect(job.run).toHaveBeenCalledTimes(1);
  });

  it("never runs before its time, and catches up any time later that day", async () => {
    const job = testJob();
    const connect = vi.spyOn(pool, "connect");
    expect(await runDailyJob(job, { now: at("06:59") })).toBe("not-due");
    expect(connect).not.toHaveBeenCalled();
    expect(job.run).not.toHaveBeenCalled();
    // The server slept through 07:00 and wakes at 16:20.
    expect(await runDailyJob(job, { now: at("16:20") })).toBe("ran");
  });

  it("records a failure and runs again on the next try", async () => {
    const job = testJob({ run: vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValue("ok.") });
    expect(await runDailyJob(job, { now: at("08:00") })).toBe("failed");
    expect(await runRow("test-job")).toEqual({ status: "failed", error: "boom" });
    expect(consoleError).toHaveBeenCalledWith(expect.stringMatching(/^\[jobs\] test-job \(schedule\) failed after \d+ ms: boom$/));
    expect(await runDailyJob(job, { now: at("08:05"), source: "trigger" })).toBe("ran");
    expect(await runRow("test-job")).toEqual({ status: "done", error: null });
  });

  it("claims a run a stopped server left running", async () => {
    await pool.query("INSERT INTO job_runs (job, run_date, status) VALUES ('test-job', $1, 'running')", [DAY]);
    const job = testJob();
    expect(await runDailyJob(job, { now: at("08:00") })).toBe("ran");
  });

  it("is busy while another server holds its lock, and runs once it is free", async () => {
    const other = await pool.connect();
    try {
      await other.query("SELECT pg_advisory_lock(hashtext('job:test-job'))");
      const job = testJob();
      expect(await runDailyJob(job, { now: at("08:00") })).toBe("busy");
      expect(job.run).not.toHaveBeenCalled();
      await other.query("SELECT pg_advisory_unlock(hashtext('job:test-job'))");
      expect(await runDailyJob(job, { now: at("08:00") })).toBe("ran");
    } finally {
      other.release();
    }
  });

  it("runs again only when forced", async () => {
    const job = testJob();
    await runDailyJob(job, { now: at("08:00") });
    expect(await runDailyJob(job, { now: at("09:00"), force: true })).toBe("ran");
    expect(job.run).toHaveBeenCalledTimes(2);
  });

  it("does not exist when disabled", async () => {
    const job = testJob({ enabled: () => false });
    expect(await runDailyJob(job, { now: at("08:00") })).toBe("disabled");
    expect(job.run).not.toHaveBeenCalled();
  });
});

describe("the daily tick", () => {
  it("has the jobs at their times, in order", () => {
    expect(DAILY_JOBS.map((job) => `${job.at} ${job.name}`)).toEqual([
      "00:00 expire-products",
      "00:00 missed-pickups",
      "00:10 credit-renewals",
      "03:00 demo-reset",
      "03:30 upload-cleanup",
      "04:00 report-cleanup",
      "07:00 reminders",
    ]);
    // Multiples of 5 minutes: the 5-minute tick starts each on time.
    for (const job of DAILY_JOBS) expect(Number(job.at.slice(3)) % 5).toBe(0);
  });

  it("runs the due jobs in order, never the reminders before 07:00", async () => {
    vi.stubEnv("DEMO_MODE", "false");
    const results = await tickDailyJobs(at("06:55"));
    expect(Object.keys(results)).toEqual(["expire-products", "missed-pickups", "credit-renewals", "upload-cleanup", "report-cleanup"]);
    expect(Object.values(results).every((status) => status === "ran")).toBe(true);
    expect(sendReminders).not.toHaveBeenCalled();

    expect(await tickDailyJobs(at("07:00"))).toEqual({ reminders: "ran" });
    expect(sendReminders).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
  });

  it("never queries the database once the day's jobs are done", async () => {
    vi.stubEnv("DEMO_MODE", "false");
    await tickDailyJobs(at("07:00"));
    const connect = vi.spyOn(pool, "connect");
    const query = vi.spyOn(pool, "query");
    for (const time of ["07:05", "12:00", "23:55"]) expect(await tickDailyJobs(at(time))).toEqual({});
    expect(connect).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
    expect(expireProducts).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
  });

  it("waits after a failure instead of trying on every tick", async () => {
    vi.stubEnv("DEMO_MODE", "false");
    vi.mocked(expireProducts).mockRejectedValueOnce(new Error("database is down"));
    expect((await tickDailyJobs(at("01:00")))["expire-products"]).toBe("failed");
    expect((await tickDailyJobs(at("01:05")))["expire-products"]).toBeUndefined();
    expect(expireProducts).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
  });

  it("knows the demo reset only in demo mode", () => {
    vi.stubEnv("DEMO_MODE", "false");
    expect(findDailyJob("demo-reset")!.enabled!()).toBe(false);
    vi.stubEnv("DEMO_MODE", "true");
    expect(findDailyJob("demo-reset")!.enabled!()).toBe(true);
    vi.unstubAllEnvs();
  });
});
