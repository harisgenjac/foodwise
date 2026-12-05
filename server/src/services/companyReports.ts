import pool from "../config/db.js";
import type { CsvCell } from "../utils/csv.js";
import {
  type ReportLanguage,
  branchStatusLabel,
  branchesHeaders,
  companyImpactHeaders,
  companySalesHeaders,
  totalLabel,
} from "../utils/reportLabels.js";
import {
  IMPACT_COLUMNS,
  PICKED_UP_IN_PERIOD,
  type ImpactTotals,
  type Period,
  impactCells,
  impactRows,
  salesRows,
  storesScope,
} from "./reports.js";
import { BRANCH_STATUS } from "./branches.js";

// The headquarters' reports over its branches (/api/company/reports), with the rules of a store's own
// reports: the same period limits, language and CSV format. Deactivated branches are included, since
// their history stays. They are downloaded at once (GET /reports/<type>) or requested and generated
// in the background (/reports/requests, see services/reportRequests.ts).

export const COMPANY_REPORT_TYPES = ["sales", "impact", "branches"] as const;
export type CompanyReportType = (typeof COMPANY_REPORT_TYPES)[number];

export const isCompanyReportType = (value: unknown): value is CompanyReportType =>
  COMPANY_REPORT_TYPES.includes(value as CompanyReportType);

const FILE_NAMES: Record<CompanyReportType, Record<ReportLanguage, string>> = {
  sales: { bs: "prodaja-firma", en: "company-sales" },
  impact: { bs: "uticaj-firma", en: "company-impact" },
  branches: { bs: "poslovnice", en: "branches" },
};

export const companyReportName = (type: CompanyReportType, lang: ReportLanguage) => FILE_NAMES[type][lang];

// The branches a report covers: the one given, or every branch of the company.
export const companyReportBranchIds = async (companyId: number, branchId: number | null) => {
  if (branchId !== null) return [branchId];
  const branches = await pool.query<{ id: number }>(
    "SELECT users.id FROM users WHERE users.company_id = $1 AND users.role = 'STORE'",
    [companyId],
  );
  return branches.rows.map((row) => row.id);
};

interface BranchReportRow extends ImpactTotals {
  is_total: number;
  branch_name: string | null;
  status: string;
}

// One row per branch (also those without pickups) plus a total row, where partners are counted
// once across the branches.
const branchesRows = async (branchIds: number[], period: Period, lang: ReportLanguage): Promise<CsvCell[][]> => {
  const result = await pool.query<BranchReportRow>(
    `SELECT GROUPING(users.id) AS is_total, users.business_name AS branch_name, ${BRANCH_STATUS} AS status,
       ${IMPACT_COLUMNS}
     FROM users
     LEFT JOIN (order_items
       JOIN products ON order_items.product_id = products.id
       JOIN users AS parties ON order_items.restaurant_id = parties.id)
       ON products.store_id = users.id AND ${PICKED_UP_IN_PERIOD}
     WHERE users.id = ANY($1::int[])
     GROUP BY GROUPING SETS ((users.id, users.business_name, users.deactivated_at, users.is_blocked), ())
     ORDER BY GROUPING(users.id) ASC, users.business_name ASC, users.id ASC`,
    [branchIds, period.from, period.to],
  );
  return result.rows.map((row) =>
    row.is_total
      ? [totalLabel(lang), null, ...impactCells(row)]
      : [row.branch_name, branchStatusLabel(lang, row.status), ...impactCells(row)],
  );
};

// The headers and rows of a company report. The last row is always the totals row.
// - sales: every pickup of the branches, with the branch first.
// - impact: food saved per month across the branches; partners are the distinct restaurants.
// - branches: one row per branch plus the total.
export const companyReportRows = async (
  type: CompanyReportType,
  branchIds: number[],
  period: Period,
  lang: ReportLanguage,
): Promise<{ headers: string[]; rows: CsvCell[][] }> => {
  if (type === "sales") {
    return {
      headers: companySalesHeaders(lang),
      rows: await salesRows(storesScope(), branchIds, period, lang, { withBranch: true }),
    };
  }
  if (type === "impact") {
    return { headers: companyImpactHeaders(lang), rows: await impactRows(storesScope(), branchIds, period, lang) };
  }
  return { headers: branchesHeaders(lang), rows: await branchesRows(branchIds, period, lang) };
};
