import type { Request, Response } from "express";
import pool from "../config/db.js";
import { isValidDate } from "../utils/dates.js";
import type { CsvCell } from "../utils/csv.js";
import { type ReportLanguage, categoryLabel, impactHeaders, salesHeaders, totalLabel } from "../utils/reportLabels.js";
import type { Role } from "../types/auth.js";
import { formatOrderCode } from "./orders/codes.js";

// The report queries and helpers shared by a store's or restaurant's own reports (/api/reports)
// and the headquarters' company reports (/api/company/reports). Every report counts only
// picked-up (Completed) order items, by the day they were picked up; pickups count orders.

// Longest period a report may cover: one (leap) year, both days included.
const MAX_PERIOD_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface Period {
  from: string;
  to: string;
}

// Both dates are required (YYYY-MM-DD), from <= to, and at most MAX_PERIOD_DAYS long.
export const parsePeriod = (query: Request["query"]): Period | null => {
  const { from, to } = query;
  if (!isValidDate(from) || !isValidDate(to)) return null;
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  if (days < 1 || days > MAX_PERIOD_DAYS) return null;
  return { from, to };
};

// The download name of a report: "<name>-<from>-<to>.csv".
export const csvFileName = (name: string, period: Period) => `${name}-${period.from}-${period.to}.csv`;

export const csvHeaders = (fileName: string) => ({
  "Content-Type": "text/csv; charset=utf-8",
  "Content-Disposition": `attachment; filename="${fileName}"`,
});

export const sendCsv = (res: Response, name: string, period: Period, csv: string) => {
  res.set(csvHeaders(csvFileName(name, period)));
  return res.status(200).send(csv);
};

// The reports of a store or restaurant (/api/reports): the same two for both roles today, each
// covering only the caller's own pickups. A new report adds its id here, its rows in ownReportRows
// and its file name in ownReportName (and an entry in the client's REPORTS list).
export const REPORT_TYPES = ["sales", "impact"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

const REPORTS_BY_ROLE: Partial<Record<Role, readonly ReportType[]>> = {
  STORE: REPORT_TYPES,
  RESTAURANT: REPORT_TYPES,
};

export const isReportType = (role: Role, value: unknown): value is ReportType =>
  (REPORTS_BY_ROLE[role] ?? []).includes(value as ReportType);

// The file name's first part: a store's sales are "prodaja"/"sales", a restaurant's "kupovine"/"purchases".
export const ownReportName = (type: ReportType, role: Role, lang: ReportLanguage) => {
  if (type === "impact") return lang === "en" ? "impact" : "uticaj";
  if (role === "STORE") return lang === "en" ? "sales" : "prodaja";
  return lang === "en" ? "purchases" : "kupovine";
};

// The headers and rows of one of the caller's own reports. The last row is always the totals row.
export const ownReportRows = async (
  type: ReportType,
  role: Role,
  userId: number,
  period: Period,
  lang: ReportLanguage,
): Promise<{ headers: string[]; rows: CsvCell[][] }> =>
  type === "sales"
    ? { headers: salesHeaders(lang, role), rows: await salesRows(pickupOwnership(role), userId, period, lang) }
    : { headers: impactHeaders(lang, role), rows: await impactRows(pickupOwnership(role), userId, period, lang) };

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

// Whose pickups a report covers. `owner` is a condition on $1 (the periods are $2 and $3);
// `partyJoin` joins the other side of the pickup as `parties`.
interface PickupScope {
  owner: string;
  partyJoin: string;
}

// Items belong to the caller through the product (store) or the item (restaurant); `parties` is the
// other side of the handover.
export const pickupOwnership = (role: string): PickupScope =>
  role === "STORE"
    ? { owner: "products.store_id = $1", partyJoin: "order_items.restaurant_id = parties.id" }
    : { owner: "order_items.restaurant_id = $1", partyJoin: "products.store_id = parties.id" };

// The pickups of a set of stores (a company's branches); the other party is the restaurant.
export const storesScope = (): PickupScope => ({
  owner: "products.store_id = ANY($1::int[])",
  partyJoin: "order_items.restaurant_id = parties.id",
});

// Food saved in one row: g/kg as kg, ml/l as l, kom and pak as pieces (like the admin statistics),
// the value paid and the savings against the original price. A pickup is an
// order (all its accepted items are handed over at once).
export const IMPACT_COLUMNS = `
  COUNT(DISTINCT order_items.order_id) AS pickups,
  COUNT(DISTINCT parties.id) AS partners,
  COALESCE(SUM(CASE products.unit
    WHEN 'kg' THEN order_items.quantity
    WHEN 'g' THEN order_items.quantity / 1000 END), 0) AS kg,
  COALESCE(SUM(CASE products.unit
    WHEN 'l' THEN order_items.quantity
    WHEN 'ml' THEN order_items.quantity / 1000 END), 0) AS l,
  COALESCE(SUM(CASE WHEN products.unit IN ('kom', 'pak') THEN order_items.quantity END), 0) AS pieces,
  ROUND(SUM(order_items.unit_price * order_items.quantity), 2) AS value,
  ROUND(SUM(GREATEST(products.original_price - order_items.unit_price, 0) * order_items.quantity), 2) AS savings`;

export const PICKED_UP_IN_PERIOD = `order_items.status = 'Completed'
  AND order_items.picked_up_at::date BETWEEN $2 AND $3`;

interface SalesRow {
  branch_name?: string;
  picked_up_on: string;
  code: string;
  product_name: string;
  category: string;
  party_name: string;
  city: string | null;
  quantity: string;
  unit: string;
  unit_price: string;
  original_price: string;
  total: string;
  savings: string;
}

// One row per picked-up order item in the period (with its order's code) plus a totals row. Quantities are in different
// units, so only the money columns are summed. With `withBranch` the store's name comes first.
export const salesRows = async (
  scope: PickupScope,
  owner: number | number[],
  period: Period,
  lang: ReportLanguage,
  { withBranch = false } = {},
): Promise<CsvCell[][]> => {
  const result = await pool.query<SalesRow>(
    `SELECT
       ${withBranch ? "stores.business_name AS branch_name," : ""}
       to_char(order_items.picked_up_at, 'YYYY-MM-DD') AS picked_up_on,
       orders.code,
       products.name AS product_name,
       products.category,
       COALESCE(parties.business_name, parties.first_name || ' ' || parties.last_name, parties.email) AS party_name,
       cities.name AS city,
       order_items.quantity,
       products.unit,
       order_items.unit_price,
       products.original_price,
       ROUND(order_items.unit_price * order_items.quantity, 2) AS total,
       ROUND(GREATEST(products.original_price - order_items.unit_price, 0) * order_items.quantity, 2) AS savings
     FROM order_items
     JOIN orders ON orders.id = order_items.order_id
     JOIN products ON order_items.product_id = products.id
     JOIN users AS stores ON stores.id = products.store_id
     JOIN users AS parties ON ${scope.partyJoin}
     LEFT JOIN cities ON cities.id = parties.city_id
     WHERE ${scope.owner}
       AND ${PICKED_UP_IN_PERIOD}
     ORDER BY order_items.picked_up_at ASC, orders.id ASC, order_items.id ASC`,
    [owner, period.from, period.to],
  );

  const branch = (row: SalesRow): CsvCell[] => (withBranch ? [row.branch_name ?? null] : []);
  const rows: CsvCell[][] = result.rows.map((row) => [
    ...branch(row),
    row.picked_up_on,
    formatOrderCode(row.code),
    row.product_name,
    categoryLabel(lang, row.category),
    row.party_name,
    row.city,
    Number(row.quantity),
    row.unit,
    Number(row.unit_price),
    Number(row.original_price),
    Number(row.total),
    Number(row.savings),
  ]);
  rows.push([
    totalLabel(lang),
    ...Array<null>(withBranch ? 10 : 9).fill(null),
    sum(result.rows.map((row) => Number(row.total))),
    sum(result.rows.map((row) => Number(row.savings))),
  ]);
  return rows;
};

export interface ImpactTotals {
  pickups: string;
  partners: string;
  kg: string;
  l: string;
  pieces: string;
  value: string | null;
  savings: string | null;
}

interface ImpactRow extends ImpactTotals {
  month: string | null;
}

// The IMPACT_COLUMNS of a row as CSV cells.
export const impactCells = (row: ImpactTotals): CsvCell[] => [
  Number(row.pickups),
  Number(row.partners),
  Number(row.kg),
  Number(row.l),
  Number(row.pieces),
  Number(row.value ?? 0),
  Number(row.savings ?? 0),
];

// Food saved per month plus a total row. GROUPING SETS adds the whole-period row (month NULL), so
// partners are counted once across the period instead of being added up month by month.
export const impactRows = async (
  scope: PickupScope,
  owner: number | number[],
  period: Period,
  lang: ReportLanguage,
): Promise<CsvCell[][]> => {
  const result = await pool.query<ImpactRow>(
    `SELECT
       to_char(order_items.picked_up_at, 'YYYY-MM') AS month,
       ${IMPACT_COLUMNS}
     FROM order_items
     JOIN products ON order_items.product_id = products.id
     JOIN users AS parties ON ${scope.partyJoin}
     WHERE ${scope.owner}
       AND ${PICKED_UP_IN_PERIOD}
     GROUP BY GROUPING SETS ((to_char(order_items.picked_up_at, 'YYYY-MM')), ())
     ORDER BY month ASC NULLS LAST`,
    [owner, period.from, period.to],
  );
  return result.rows.map((row) => [row.month ?? totalLabel(lang), ...impactCells(row)]);
};
