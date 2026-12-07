import axios from "axios";
import type { TFunction } from "i18next";
import type { AdminCreditRequest, CreditRequest, CreditRequestStatus } from "../types/index.js";

// "Standard · 40 credits" for a subscription, "+10 credits" for a top-up.
export const describeCreditRequest = (request: CreditRequest, t: TFunction) =>
  request.request_type === "SUBSCRIPTION"
    ? `${request.plan_name} · ${t("credits.profile.planCredits", { count: request.credits })}`
    : `+${t("credits.profile.creditsCount", { count: request.credits })}`;

// Who a request is for, as the admin sees it: "Zornik d.o.o. → Zornik Tuzla" for a branch.
export const creditRequestUser = (request: AdminCreditRequest) => {
  const name = request.user_business_name || request.user_email;
  return request.company_name ? `${request.company_name} → ${name}` : name;
};

// Who sent a request, for the admin: the headquarters for its branch or the renewal job; null
// for a user's own request.
export const creditRequestSender = (request: AdminCreditRequest, t: TFunction) => {
  if (request.source === "AUTO_RENEW") return t("admin.creditRequests.sentByRenewal");
  if (request.requested_by_role === "COMPANY") {
    return t("admin.creditRequests.sentByCompany", { email: request.requested_by_email ?? "" });
  }
  return null;
};

export const CREDIT_REQUEST_STATUS_STYLES: Record<CreditRequestStatus, string> = {
  PENDING: "bg-warning-100 text-warning-800",
  APPROVED: "bg-success-100 text-success-800",
  REJECTED: "bg-danger-50 text-danger-700",
  CANCELLED: "bg-neutral-100 text-neutral-600",
  EXPIRED: "bg-neutral-100 text-neutral-600",
  COMPANY_REVIEW: "bg-info-50 text-info-700",
  COMPANY_REJECTED: "bg-danger-50 text-danger-700",
};

// The server's 402 when a product or order needs a credit the user does not have.
export interface CreditError {
  hasActiveSubscription: boolean;
  // Where the user can fix it: the subscription or the top-up section of My profile.
  actionUrl: string;
}

export const getCreditError = (err: unknown): CreditError | null => {
  if (!axios.isAxiosError(err) || err.response?.status !== 402) return null;
  const data = err.response.data;
  if (data?.code !== "INSUFFICIENT_CREDITS") return null;
  return {
    hasActiveSubscription: Boolean(data.hasActiveSubscription),
    actionUrl: typeof data.actionUrl === "string" ? data.actionUrl : "/my-profile",
  };
};

// Sections of My profile the banners, notices and links point to (the server's actionUrl too).
export const SUBSCRIPTION_SECTION = "subscription";
export const TOPUP_SECTION = "topup";

// Share of the month's credits used, 0–100 (0 when there are none).
export const usagePercent = (used: number, total: number) =>
  total > 0 ? Math.min(100, Math.max(0, (used / total) * 100)) : 0;

// Progress bar color: success up to 70%, warning above 70% and below 90%, danger from 90%.
export const usageBarColor = (percent: number) =>
  percent >= 90 ? "bg-danger-500" : percent > 70 ? "bg-warning-500" : "bg-success-600";

// The same thresholds as a StatCard tone.
export const usageTone = (percent: number) => (percent >= 90 ? "danger" : percent > 70 ? "warning" : "success");

// From this share of used credits on, the banner tells the user how many are left.
export const LOW_CREDITS_PERCENT = 80;

// Credit days and months change at 00:00 in Europe/Sarajevo, like on the server (creditDay and
// creditMonth in server/src/utils/creditTime.ts; credits.test.ts checks that both agree). The zone
// is explicit, so a browser in another time zone gets the same month as the server.
export const CREDIT_TIMEZONE = "Europe/Sarajevo";

const creditDayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: CREDIT_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" });

// The credit day of an instant as YYYY-MM-DD.
export const creditDay = (now = new Date()) => creditDayFormat.format(now);

// The credit month of an instant as its first day, YYYY-MM-01.
export const currentCreditMonth = (now = new Date()) => `${creditDay(now).slice(0, 7)}-01`;

// Whether the credit month has already started (it is not its first day): a plan bought now still
// costs the full month.
export const creditMonthStarted = (now = new Date()) => creditDay(now) !== currentCreditMonth(now);

// Whole days from today (the credit day) to a YYYY-MM-DD date; 0 on that day itself, never negative.
export const creditDaysLeft = (date: string, now = new Date()) => {
  const today = creditDay(now);
  const toUtc = (value: string) => Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)));
  return Math.max(0, Math.round((toUtc(date) - toUtc(today)) / 86_400_000));
};

// The usage bar's colour on a dark green background: lime instead of the success green, then the
// same amber and red thresholds as usageBarColor. `bar` fills a bar, `ring` strokes an SVG ring.
export const darkUsageColor = (percent: number) => {
  const tone = usageTone(percent);
  if (tone === "danger") return { bar: "bg-danger-400", ring: "stroke-danger-400" };
  if (tone === "warning") return { bar: "bg-warning-400", ring: "stroke-warning-400" };
  return { bar: "bg-lime", ring: "stroke-lime" };
};

// The month after a YYYY-MM-01 month.
export const nextCreditMonth = (month: string) => {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  return monthNumber === 12 ? `${year + 1}-01-01` : `${year}-${String(monthNumber + 1).padStart(2, "0")}-01`;
};

// The last day of a YYYY-MM-01 month as YYYY-MM-DD.
export const creditMonthEnd = (month: string) => {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return `${month.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`;
};

// "October 2026" with the month names from the dashboard translations (browsers lack Bosnian ones).
export const formatCreditMonth = (month: string, monthNames: string[]) =>
  `${monthNames[Number(month.slice(5, 7)) - 1] ?? ""} ${month.slice(0, 4)}`;
