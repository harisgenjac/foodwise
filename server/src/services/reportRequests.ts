import fs from "fs";
import pool from "../config/db.js";
import type { Role } from "../types/auth.js";
import { csvHeader, csvLines } from "../utils/csv.js";
import { createNotification } from "../utils/notifications.js";
import type { ReportLanguage } from "../utils/reportLabels.js";
import { type Period, type ReportType, csvFileName, ownReportName, ownReportRows } from "./reports.js";
import {
  type CompanyReportType,
  companyReportBranchIds,
  companyReportName,
  companyReportRows,
} from "./companyReports.js";
import { newReportFileName, removeReportFile, reportFilePath } from "./storage.js";

// Requested reports (/api/reports/requests, and /api/company/reports/requests for a headquarters): a
// store, restaurant or company asks for one of its reports for a period (a company's covers all its
// branches or the one in `branch_id`), the row is QUEUED, an in-process job writes the CSV (RUNNING,
// with progress) and stores the file (READY, downloadable for REPORT_DAYS), or FAILED. The jobs of one
// user run one at a time, in the order they were requested; different users' jobs run side by side.
// The cleanup job (jobs/reportRequests.ts) expires old files and fails requests a stopped server left
// behind.

export type ReportRequestStatus = "QUEUED" | "RUNNING" | "READY" | "FAILED" | "EXPIRED";
// A store's or restaurant's own report type, or a company's.
export type RequestedReportType = ReportType | CompanyReportType;

// How long a ready file can be downloaded.
export const REPORT_DAYS = 7;
// How many requests the list shows.
export const REPORT_LIST_SIZE = 25;
// At most this many of a user's requests may wait or run at once.
export const MAX_OPEN_REPORTS = 5;
// Rows written between two progress updates.
const CHUNK_ROWS = 500;
// The query is the first part of the work; writing the rows is the rest.
const QUERY_PROGRESS = 10;

interface ReportRequestRow {
  id: number;
  user_id: number;
  report_type: RequestedReportType;
  branch_id: number | null;
  branch_name: string | null;
  company_id: number | null;
  period_from: string;
  period_to: string;
  language: ReportLanguage;
  status: ReportRequestStatus;
  progress: number;
  estimated_seconds: number | null;
  file_path: string | null;
  row_count: number | null;
  requested_at: Date;
  finished_at: Date | null;
  expires_at: Date | null;
  role: Role;
}

// A ready file past its expiry date counts as EXPIRED even before the cleanup job marks it.
const STATUS = `CASE WHEN report_requests.status = 'READY' AND report_requests.expires_at <= NOW()
  THEN 'EXPIRED'::report_request_status ELSE report_requests.status END`;

const COLUMNS = `report_requests.id, report_requests.user_id, report_requests.report_type,
  report_requests.branch_id, branches.business_name AS branch_name, users.company_id,
  report_requests.period_from, report_requests.period_to, report_requests.language,
  ${STATUS} AS status, report_requests.progress, report_requests.estimated_seconds,
  report_requests.file_path, report_requests.row_count, report_requests.requested_at,
  report_requests.finished_at, report_requests.expires_at, users.role`;

// The owner and, for a company report about one branch, the branch.
const FROM = `report_requests
  JOIN users ON users.id = report_requests.user_id
  LEFT JOIN users AS branches ON branches.id = report_requests.branch_id`;

// The file name's first part: a company's reports have their own names.
export const reportRequestName = (row: Pick<ReportRequestRow, "report_type" | "role" | "language">) =>
  row.role === "COMPANY"
    ? companyReportName(row.report_type as CompanyReportType, row.language)
    : ownReportName(row.report_type as ReportType, row.role, row.language);

// The headers and rows of a request's report; a company's covers its branches (or the one asked for)
// as they are when the report is generated.
const reportRequestRows = async (row: ReportRequestRow, period: Period) =>
  row.role === "COMPANY"
    ? companyReportRows(
        row.report_type as CompanyReportType,
        await companyReportBranchIds(row.company_id!, row.branch_id),
        period,
        row.language,
      )
    : ownReportRows(row.report_type as ReportType, row.role, row.user_id, period, row.language);

// What the client gets: no file path and no error text (the error is only logged and stored).
const toResponse = (row: ReportRequestRow) => {
  const period = { from: row.period_from, to: row.period_to };
  return {
    id: row.id,
    type: row.report_type,
    branch_id: row.branch_id,
    branch_name: row.branch_name,
    from: row.period_from,
    to: row.period_to,
    language: row.language,
    status: row.status,
    progress: row.progress,
    estimated_seconds: row.estimated_seconds,
    row_count: row.row_count,
    file_name: csvFileName(reportRequestName(row), period),
    requested_at: row.requested_at,
    finished_at: row.finished_at,
    expires_at: row.expires_at,
  };
};

export type ReportRequest = ReturnType<typeof toResponse>;

const findRequest = async (id: number) => {
  const result = await pool.query<ReportRequestRow>(`SELECT ${COLUMNS} FROM ${FROM} WHERE report_requests.id = $1`, [id]);
  return result.rows[0] ?? null;
};

// The caller's own request, or null (another user's request is "not found", never "forbidden").
export const findOwnRequest = async (userId: number, id: number) => {
  const row = await findRequest(id);
  return row && row.user_id === userId ? row : null;
};

export const listReportRequests = async (userId: number): Promise<ReportRequest[]> => {
  const result = await pool.query<ReportRequestRow>(
    `SELECT ${COLUMNS}
     FROM ${FROM}
     WHERE report_requests.user_id = $1
     ORDER BY report_requests.requested_at DESC, report_requests.id DESC
     LIMIT $2`,
    [userId, REPORT_LIST_SIZE],
  );
  return result.rows.map(toResponse);
};

export const countOpenRequests = async (userId: number) => {
  const result = await pool.query<{ count: string }>(
    "SELECT COUNT(*) AS count FROM report_requests WHERE report_requests.user_id = $1 AND report_requests.status IN ('QUEUED', 'RUNNING')",
    [userId],
  );
  return Number(result.rows[0]!.count);
};

// Stores a QUEUED request and starts its job; returns the new row. `branchId` only for a company
// report about one of its branches (the caller checks it is the company's).
export const createReportRequest = async (
  userId: number,
  type: RequestedReportType,
  period: Period,
  lang: ReportLanguage,
  branchId: number | null = null,
): Promise<ReportRequest> => {
  const inserted = await pool.query<{ id: number }>(
    `INSERT INTO report_requests (user_id, report_type, period_from, period_to, language, branch_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING report_requests.id`,
    [userId, type, period.from, period.to, lang, branchId],
  );
  const id = inserted.rows[0]!.id;
  const row = (await findRequest(id))!;
  enqueueReportJob(userId, id);
  return toResponse(row);
};

// The estimated seconds left, from the pace so far (null until something was written).
export const estimateSecondsLeft = (elapsedMs: number, done: number, total: number) => {
  if (done <= 0) return null;
  return Math.max(0, Math.ceil(((elapsedMs / done) * (total - done)) / 1000));
};

// The percent after writing `written` of `total` rows: the query counts for QUERY_PROGRESS, and 100
// only comes with READY.
export const progressAfter = (written: number, total: number) =>
  total <= 0 ? 99 : Math.min(99, QUERY_PROGRESS + Math.floor(((100 - QUERY_PROGRESS) * written) / total));

interface RunOptions {
  // Rows per progress update (tests use small chunks).
  chunkRows?: number;
  // Called after each progress update (tests).
  onProgress?: (progress: number, estimatedSeconds: number | null) => void;
}

const writeChunk = (stream: fs.WriteStream, text: string) =>
  new Promise<void>((resolve, reject) => {
    stream.write(text, (error) => (error ? reject(error) : resolve()));
  });

const closeStream = (stream: fs.WriteStream) =>
  new Promise<void>((resolve, reject) => {
    stream.end((error?: Error | null) => (error ? reject(error) : resolve()));
  });

// Generates one request: claims it (QUEUED → RUNNING, so it runs once), runs the report's query,
// writes the CSV in chunks with the progress and the estimate, then marks it READY with the file,
// the row count (data rows, without the totals row) and the expiry, and notifies the user in the
// same transaction. Any error marks it FAILED (the error logged and stored) and deletes the partial file.
export const runReportRequest = async (id: number, { chunkRows = CHUNK_ROWS, onProgress }: RunOptions = {}) => {
  const claimed = await pool.query<{ id: number }>(
    `UPDATE report_requests SET status = 'RUNNING', started_at = NOW(), progress = 0, estimated_seconds = NULL
     WHERE report_requests.id = $1 AND report_requests.status = 'QUEUED'
     RETURNING report_requests.id`,
    [id],
  );
  if (claimed.rowCount === 0) return;
  const request = (await findRequest(id))!;
  const fileName = newReportFileName(id);
  const filePath = reportFilePath(fileName)!;
  const startedAt = Date.now();
  let stream: fs.WriteStream | null = null;

  const setProgress = async (progress: number, estimatedSeconds: number | null) => {
    await pool.query(
      "UPDATE report_requests SET progress = $2, estimated_seconds = $3 WHERE report_requests.id = $1 AND report_requests.status = 'RUNNING'",
      [id, progress, estimatedSeconds],
    );
    onProgress?.(progress, estimatedSeconds);
  };

  try {
    const period = { from: request.period_from, to: request.period_to };
    const { headers, rows } = await reportRequestRows(request, period);
    await setProgress(QUERY_PROGRESS, null);

    stream = fs.createWriteStream(filePath, { encoding: "utf8" });
    await writeChunk(stream, csvHeader(headers));
    for (let written = 0; written < rows.length; ) {
      const chunk = rows.slice(written, written + chunkRows);
      await writeChunk(stream, csvLines(chunk));
      written += chunk.length;
      if (written < rows.length) {
        await setProgress(progressAfter(written, rows.length), estimateSecondsLeft(Date.now() - startedAt, written, rows.length));
      }
    }
    await closeStream(stream);
    stream = null;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE report_requests
         SET status = 'READY', progress = 100, estimated_seconds = NULL, file_path = $2, row_count = $3,
             finished_at = NOW(), expires_at = NOW() + make_interval(days => $4)
         WHERE report_requests.id = $1`,
        [id, fileName, Math.max(0, rows.length - 1), REPORT_DAYS],
      );
      await createNotification(client, { userId: request.user_id, type: "REPORT_READY", message: "Your report is ready." });
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error(`Error while generating report request ${id}:`, error);
    if (stream) stream.destroy();
    await removeReportFile(fileName);
    await pool
      .query(
        `UPDATE report_requests SET status = 'FAILED', estimated_seconds = NULL, error = $2, finished_at = NOW()
         WHERE report_requests.id = $1`,
        [id, error instanceof Error ? error.message : String(error)],
      )
      .catch((updateError) => console.error(`Error while marking report request ${id} as failed:`, updateError));
  }
};

// The in-process queue: one chain of jobs per user, so a user's reports are generated one at a time.
const chains = new Map<number, Promise<void>>();

export const enqueueReportJob = (userId: number, id: number) => {
  const previous = chains.get(userId) ?? Promise.resolve();
  const next = previous.then(() => runReportRequest(id)).catch((error) => {
    console.error(`Error in the report job of request ${id}:`, error);
  });
  chains.set(userId, next);
  void next.then(() => {
    if (chains.get(userId) === next) chains.delete(userId);
  });
};

// Resolves once every queued job of this process has finished (tests).
export const waitForReportJobs = async () => {
  while (chains.size > 0) await Promise.all([...chains.values()]);
};
