import fs from "fs";
import type { Request, Response } from "express";
import { parseId } from "../utils/params.js";
import { parseReportLanguage } from "../utils/reportLabels.js";
import { csvFileName, csvHeaders, isReportType, ownReportName, parsePeriod } from "../services/reports.js";
import {
  MAX_OPEN_REPORTS,
  countOpenRequests,
  createReportRequest,
  findOwnRequest,
  listReportRequests,
} from "../services/reportRequests.js";
import { reportFilePath } from "../services/storage.js";

// POST /reports/requests { type, from, to, lang }: a report of the caller's role for a period
// (the same rules as the direct downloads), generated in the background.
export const requestReport = async (req: Request, res: Response) => {
  const { id: userId, role } = req.user!;
  const { type, lang } = req.body;
  if (!isReportType(role, type)) {
    return res.status(400).json({ error: "Report type is not valid." });
  }
  const period = parsePeriod(req.body);
  if (!period) {
    return res.status(400).json({ error: "Invalid period." });
  }

  try {
    if ((await countOpenRequests(userId)) >= MAX_OPEN_REPORTS) {
      return res.status(409).json({ error: "You have too many reports in progress. Wait until one is ready." });
    }
    const request = await createReportRequest(userId, type, period, parseReportLanguage(lang));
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
    const name = ownReportName(request.report_type, request.role, request.language);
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
// same report, period and language.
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
    );
    return res.status(201).json({ message: "Report requested.", request });
  } catch (error) {
    console.error("Error while retrying a report:", error);
    return res.status(500).json({ error: "An error occurred while requesting the report." });
  }
};
