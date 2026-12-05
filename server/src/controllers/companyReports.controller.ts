import type { Request, Response } from "express";
import pool from "../config/db.js";
import { toCsv } from "../utils/csv.js";
import { parseReportLanguage } from "../utils/reportLabels.js";
import { parsePeriod, sendCsv } from "../services/reports.js";
import {
  type CompanyReportType,
  companyReportBranchIds,
  companyReportName,
  companyReportRows,
} from "../services/companyReports.js";
import { BRANCH_NOT_FOUND, findCompanyBranch } from "../services/branches.js";
import { callerCompanyId } from "./companyBranches.controller.js";

// The headquarters' reports over its branches, downloaded at once (services/companyReports.ts; the
// Reports page requests them instead, see reportRequests.controller.ts). `branch_id` narrows a
// report to one of the company's branches; any other id answers 404.
const companyReport = (type: CompanyReportType) => async (req: Request, res: Response) => {
  const period = parsePeriod(req.query);
  if (!period) {
    return res.status(400).json({ error: "Invalid period." });
  }
  const lang = parseReportLanguage(req.query.lang);

  try {
    const companyId = await callerCompanyId(req);
    let branchId: number | null = null;
    if (req.query.branch_id !== undefined) {
      const branch = await findCompanyBranch(pool, companyId, req.query.branch_id);
      if (!branch) {
        return res.status(404).json({ error: BRANCH_NOT_FOUND });
      }
      branchId = branch.id;
    }
    const branchIds = await companyReportBranchIds(companyId, branchId);
    const { headers, rows } = await companyReportRows(type, branchIds, period, lang);
    return sendCsv(res, companyReportName(type, lang), period, toCsv(headers, rows));
  } catch (error) {
    console.error("Error while generating company report:", error);
    return res.status(500).json({ error: "An error occurred while generating the report." });
  }
};

export const getCompanySalesReport = companyReport("sales");
export const getCompanyImpactReport = companyReport("impact");
export const getCompanyBranchesReport = companyReport("branches");
