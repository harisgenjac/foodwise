import type { Request, Response } from "express";
import { toCsv } from "../utils/csv.js";
import { parseReportLanguage } from "../utils/reportLabels.js";
import { type ReportType, ownReportName, ownReportRows, parsePeriod, sendCsv } from "../services/reports.js";

// The direct downloads (GET /reports/sales and /reports/impact): the whole CSV in the response.
// The Reports page requests reports instead (reportRequests.controller.ts); these stay for API
// clients and use the same queries.
const sendOwnReport = (type: ReportType) => async (req: Request, res: Response) => {
  const { id: userId, role } = req.user!;
  const period = parsePeriod(req.query);
  if (!period) {
    return res.status(400).json({ error: "Invalid period." });
  }
  const lang = parseReportLanguage(req.query.lang);

  try {
    const { headers, rows } = await ownReportRows(type, role, userId, period, lang);
    return sendCsv(res, ownReportName(type, role, lang), period, toCsv(headers, rows));
  } catch (error) {
    console.error(`Error while generating ${type} report:`, error);
    return res.status(500).json({ error: "An error occurred while generating the report." });
  }
};

// Picked-up (Completed) order items in the period: what a store sold or a restaurant bought.
export const getSalesReport = sendOwnReport("sales");

// Food saved per month through picked-up orders.
export const getImpactReport = sendOwnReport("impact");
