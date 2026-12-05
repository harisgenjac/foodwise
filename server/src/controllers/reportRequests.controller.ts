import fs from "fs";
import type { Request, Response } from "express";
import pool from "../config/db.js";
import { parseId } from "../utils/params.js";
import { parseReportLanguage } from "../utils/reportLabels.js";
import { csvFileName, csvHeaders, isReportType, parsePeriod } from "../services/reports.js";
import { isCompanyReportType } from "../services/companyReports.js";
import { BRANCH_NOT_FOUND, findCompanyBranch } from "../services/branches.js";
import {
  MAX_OPEN_REPORTS,
  countOpenRequests,
  createReportRequest,
  findOwnRequest,
  listReportRequests,
  reportRequestName,
} from "../services/reportRequests.js";
import { callerCompanyId } from "./companyBranches.controller.js";
import { reportFilePath } from "../services/storage.js";

// The handlers below serve /api/reports/requests (STORE, RESTAURANT) and
// /api/company/reports/requests (COMPANY); each request is only its owner's.

// POST /reports/requests { type, from, to, lang }: a report of the caller's role for a period
// (services/reports.ts and services/companyReports.ts), generated in the background. A company may add
// `branch_id` (one of its branches, otherwise 404) to narrow the report to that branch.
export const requestReport = async (req: Request, res: Response) => {
  const { id: userId, role } = req.user!;
  const { type, lang, branch_id: branchParam } = req.body;
  const isCompany = role === "COMPANY";
  if (isCompany ? !isCompanyReportType(type) : !isReportType(role, type)) {
    return res.status(400).json({ error: "Report type is not valid." });
  }
  const period = parsePeriod(req.body);
  if (!period) {
    return res.status(400).json({ error: "Invalid period." });
  }

  try {
    let branchId: number | null = null;
    if (isCompany && branchParam !== undefined && branchParam !== null && branchParam !== "") {
      const branch = await findCompanyBranch(pool, await callerCompanyId(req), branchParam);
      if (!branch) {
        return res.status(404).json({ error: BRANCH_NOT_FOUND });
      }
      branchId = branch.id;
    }
    if ((await countOpenRequests(userId)) >= MAX_OPEN_REPORTS) {
      return res.status(409).json({ error: "You have too many reports in progress. Wait until one is ready." });
    }
    const request = await createReportRequest(userId, type, period, parseReportLanguage(lang), branchId);
    return res.status(201).json({ message: "Report requested.", request });
  } catch (error) {
    console.error("Error while requesting a report:", error);
    return res.status(500).json({ error: "An error occurred while requesting the report." });
  }
};

// GET /reports/requests: the caller's last requests, newest first.
export const getReportRequests = async (req: Request, res: Response) => {
  try {
    return res.status(200).json({ requests: await listReportRequests(req.user!.id) });
  } catch (error) {
    console.error("Error while fetching report requests:", error);
    return res.status(500).json({ error: "An error occurred while fetching reports." });
  }
};

// GET /reports/requests/:id/download: the stored CSV of the caller's READY, unexpired request.
export const downloadReport = async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  try {
    const request = id === null ? null : await findOwnRequest(req.user!.id, id);
    if (!request) {
      return res.status(404).json({ error: "Report not found." });
    }
    if (request.status === "EXPIRED") {
      return res.status(410).json({ error: "This report has expired. Request it again." });
    }
    if (request.status !== "READY") {
      return res.status(409).json({ error: "This report is not ready yet." });
    }
    const filePath = reportFilePath(request.file_path);
    if (!filePath || !fs.existsSync(filePath)) {
      console.error(`Report request ${request.id} is READY but its file is missing.`);
      return res.status(410).json({ error: "This report has expired. Request it again." });
    }
    const name = reportRequestName(request);
    res.set(csvHeaders(csvFileName(name, { from: request.period_from, to: request.period_to })));
    const stream = fs.createReadStream(filePath);
    stream.on("error", (error) => {
      console.error("Error while sending a report file:", error);
      if (!res.headersSent) res.status(500).json({ error: "An error occurred while downloading the report." });
      else res.destroy();
    });
    res.status(200);
    stream.pipe(res);
  } catch (error) {
    console.error("Error while downloading a report:", error);
    return res.status(500).json({ error: "An error occurred while downloading the report." });
  }
};

// POST /reports/requests/:id/retry: the caller's FAILED request again, as a new request with the
// same report, period, language and branch.
export const retryReport = async (req: Request, res: Response) => {
  const { id: userId } = req.user!;
  const id = parseId(req.params.id);
  try {
    const failed = id === null ? null : await findOwnRequest(userId, id);
    if (!failed) {
      return res.status(404).json({ error: "Report not found." });
    }
    if (failed.status !== "FAILED") {
      return res.status(409).json({ error: "Only a failed report can be requested again." });
    }
    if ((await countOpenRequests(userId)) >= MAX_OPEN_REPORTS) {
      return res.status(409).json({ error: "You have too many reports in progress. Wait until one is ready." });
    }
    const request = await createReportRequest(
      userId,
      failed.report_type,
      { from: failed.period_from, to: failed.period_to },
      failed.language,
      failed.branch_id,
    );
    return res.status(201).json({ message: "Report requested.", request });
  } catch (error) {
    console.error("Error while retrying a report:", error);
    return res.status(500).json({ error: "An error occurred while requesting the report." });
  }
};
