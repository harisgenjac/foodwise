import { createHash, timingSafeEqual } from "crypto";
import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import { rateLimiters } from "../middleware/rateLimit.middleware.js";
import { DAILY_JOBS, findDailyJob, runDailyJob } from "../jobs/daily.js";

// POST /internal/jobs/:name: runs a daily job (jobs/daily.ts) if it is due and has not run today.
// The backup trigger for GitHub Actions (.github/workflows/scheduled-jobs.yml), next to the in-process
// tick; also for running the demo reset by hand.
// - Authorization: Bearer JOBS_TOKEN, compared in constant time. Without JOBS_TOKEN set, or with a
//   missing or wrong token, the answer is the plain 404 of an unknown route: the endpoint is never
//   advertised. Rate limited per IP before the token is checked.
// - :name is a daily job, or "due" (every daily job that is due, in order).
// - ?force=true only for demo-reset: resets the demo again even if it already ran today.
// - 200 { message, job: { name, status } } with status ran, already-done, not-due, busy or
//   disabled (e.g. the demo reset without DEMO_MODE); 500 when a run failed, so the workflow fails.
// One log line per call.
const router = Router();

const sha256 = (value: string) => createHash("sha256").update(value).digest();

const notFound = (res: Response) => res.status(404).json({ error: "Route not found." });

const requireJobsToken = (req: Request, res: Response, next: NextFunction) => {
  const expected = process.env.JOBS_TOKEN?.trim();
  const header = req.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  // Hashing first gives both sides the same length, so the comparison leaks nothing about it.
  if (!expected || !given || !timingSafeEqual(sha256(given), sha256(expected))) return notFound(res);
  next();
};

router.post("/jobs/:name", rateLimiters.jobs, requireJobsToken, async (req: Request, res: Response) => {
  const name = String(req.params.name);
  const force = req.query.force === "true";

  if (name === "due") {
    const results: Record<string, string> = {};
    for (const job of DAILY_JOBS) results[job.name] = await runDailyJob(job, { source: "trigger" });
    const failed = Object.values(results).includes("failed");
    console.log(`[jobs] trigger due: ${Object.entries(results).map(([job, status]) => `${job}=${status}`).join(", ")}`);
    if (failed) return res.status(500).json({ error: "A job failed." });
    return res.json({ message: "Jobs checked.", jobs: results });
  }

  const job = findDailyJob(name);
  if (!job) return notFound(res);
  if (force && job.name !== "demo-reset") {
    return res.status(400).json({ error: "Only the demo reset can be forced." });
  }
  const status = await runDailyJob(job, { source: "trigger", force });
  console.log(`[jobs] trigger ${job.name}${force ? " (forced)" : ""}: ${status}`);
  if (status === "failed") return res.status(500).json({ error: "The job failed." });
  return res.json({ message: "Job checked.", job: { name: job.name, status } });
});

export default router;
