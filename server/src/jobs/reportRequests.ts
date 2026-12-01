import cron from "node-cron";
import pool from "../config/db.js";
import { APP_TIMEZONE } from "../utils/dates.js";
import { listReportFiles, removeReportFile } from "../services/storage.js";

// A request still QUEUED or RUNNING after this long belongs to a job that stopped with its server
// (jobs live in the process), so it is marked FAILED and the user can request it again.
export const STALE_REPORT_MINUTES = 15;
// A stored file no READY request points to (its request expired, failed half-way or its user was
// deleted) is removed once it is older than this.
const ORPHAN_FILE_AGE_MS = 24 * 60 * 60 * 1000;

export interface ReportCleanupResult {
  expired: number;
  failed: number;
  orphansRemoved: number;
}

// Marks READY requests past expires_at EXPIRED (their file is deleted and the path cleared), marks
// stale open requests FAILED, and deletes stored files that no READY request uses.
export const cleanupReportRequests = async (now = new Date()): Promise<ReportCleanupResult> => {
  const expired = await pool.query<{ file_path: string | null }>(
    `WITH due AS (
       SELECT report_requests.id, report_requests.file_path
       FROM report_requests
       WHERE report_requests.status = 'READY' AND report_requests.expires_at <= $1
       FOR UPDATE
     )
     UPDATE report_requests SET status = 'EXPIRED', file_path = NULL
     FROM due
     WHERE report_requests.id = due.id
     RETURNING due.file_path`,
    [now],
  );
  for (const row of expired.rows) await removeReportFile(row.file_path);

  const failed = await pool.query(
    `UPDATE report_requests
     SET status = 'FAILED', estimated_seconds = NULL, finished_at = $1,
         error = 'The report job stopped before it finished.'
     WHERE report_requests.status IN ('QUEUED', 'RUNNING')
       AND report_requests.requested_at <= $1::timestamptz - make_interval(mins => $2)`,
    [now, STALE_REPORT_MINUTES],
  );

  const files = (await listReportFiles()).filter((file) => now.getTime() - file.modifiedAt.getTime() > ORPHAN_FILE_AGE_MS);
  let orphansRemoved = 0;
  if (files.length > 0) {
    const used = await pool.query<{ file_path: string }>(
      "SELECT report_requests.file_path FROM report_requests WHERE report_requests.file_path = ANY($1::text[])",
      [files.map((file) => file.name)],
    );
    const usedNames = new Set(used.rows.map((row) => row.file_path));
    for (const file of files) {
      if (usedNames.has(file.name)) continue;
      await removeReportFile(file.name);
      orphansRemoved += 1;
    }
  }

  return { expired: expired.rowCount ?? 0, failed: failed.rowCount ?? 0, orphansRemoved };
};

let running = false;

const runCleanup = async () => {
  if (running) return;
  running = true;
  try {
    const result = await cleanupReportRequests();
    if (result.expired + result.failed + result.orphansRemoved > 0) {
      console.log(
        `Report cleanup: ${result.expired} expired, ${result.failed} stale marked failed, ${result.orphansRemoved} unused files removed.`,
      );
    }
  } catch (error) {
    console.error("Error running the report cleanup job:", error);
  } finally {
    running = false;
  }
};

// From server.ts only (tests call cleanupReportRequests): at startup and every hour.
export const startReportCleanupJob = () => {
  void runCleanup();
  cron.schedule("0 * * * *", runCleanup, { timezone: APP_TIMEZONE });
};
