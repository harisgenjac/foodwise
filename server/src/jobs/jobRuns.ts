import type { PoolClient } from "pg";
import pool from "../config/db.js";
import { todayInAppTimezone } from "../utils/dates.js";

// The job_runs table: one row per daily job and business day (see the migration). A run is claimed
// while holding a session advisory lock on the job's name (only one server runs a job at a time,
// and a row left `running` by a server that stopped can then be claimed again safely).

export type RunStatus = "running" | "done" | "failed";

// The advisory lock of a job, on `client` (a direct connection: session locks need one). False
// when another server holds it.
export const tryLockJob = async (client: PoolClient, job: string): Promise<boolean> => {
  const result = await client.query<{ locked: boolean }>("SELECT pg_try_advisory_lock(hashtext($1)) AS locked", [`job:${job}`]);
  return result.rows[0]!.locked;
};

export const unlockJob = async (client: PoolClient, job: string) => {
  await client.query("SELECT pg_advisory_unlock(hashtext($1))", [`job:${job}`]);
};

// Claims today's run (call with the job's lock held): true when this server should run it, false
// when it is already done today. `force` runs it again even then.
export const claimRun = async (client: PoolClient, job: string, runDate: string, force = false): Promise<boolean> => {
  const result = await client.query(
    `INSERT INTO job_runs (job, run_date, status, started_at)
     VALUES ($1, $2, 'running', NOW())
     ON CONFLICT (job, run_date) DO UPDATE
       SET status = 'running', started_at = NOW(), finished_at = NULL, error = NULL
       WHERE job_runs.status <> 'done' OR $3::boolean
     RETURNING job_runs.job`,
    [job, runDate, force],
  );
  return (result.rowCount ?? 0) > 0;
};

export const finishRun = async (client: PoolClient, job: string, runDate: string, error: string | null) => {
  await client.query(
    `UPDATE job_runs SET status = $3, finished_at = NOW(), error = $4
     WHERE job_runs.job = $1 AND job_runs.run_date = $2`,
    [job, runDate, error === null ? "done" : "failed", error],
  );
};

// The release script's first demo seed counts as today's demo reset (the demo is fresh).
export const recordDemoSeeded = async (now = new Date()) => {
  await pool.query(
    `INSERT INTO job_runs (job, run_date, status, started_at, finished_at)
     VALUES ('demo-reset', $1, 'done', NOW(), NOW())
     ON CONFLICT (job, run_date) DO UPDATE SET status = 'done', finished_at = NOW(), error = NULL`,
    [todayInAppTimezone(now)],
  );
};
