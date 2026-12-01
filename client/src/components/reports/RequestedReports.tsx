import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { CloudOff, Download, FilePlus2, FileText, RotateCcw } from "lucide-react";
import EmptyCard from "../common/EmptyCard.js";
import { formatDateTime } from "../../utils/admin.js";
import { formatClock } from "../../utils/delivery.js";
import { daysFromToday, toDateInput } from "../../utils/expiry.js";
import { formatPeriod } from "../../utils/reportPeriods.js";
import { isGenerating } from "../../utils/reportRequests.js";
import type { ReportRequest, ReportRequestStatus } from "../../types/index.js";
import { DISABLED_BUTTON, HEADER_ROW, OUTLINE_BUTTON, PRIMARY_BUTTON, REPORT_CARD } from "./reportStyles.js";

interface RequestedReportsProps {
  requests: ReportRequest[];
  // The first load failed.
  error: boolean;
  // The report's name, e.g. "Izvještaj o kupovinama".
  titleOf: (request: ReportRequest) => string;
  // The request whose download or retry is in flight; its button waits.
  busyId: number | null;
  onDownload: (request: ReportRequest) => void;
  onRetry: (request: ReportRequest) => void;
}

// From lg up: Naziv / Period / Zatraženo / Status / Preostalo / Preuzimanje.
const GRID =
  "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(150px,1.1fr)_80px_130px] lg:items-center lg:gap-4";
// Below lg each row is a card: the name with the status beside it, the period, the date (and the
// time left while generating) under them, and the button across the bottom.
const PLACE = {
  name: "col-start-1 row-start-1 lg:col-auto lg:row-auto",
  period: "col-start-1 row-start-2 lg:col-auto lg:row-auto",
  requested: "col-start-1 row-start-3 lg:col-auto lg:row-auto",
  status: "col-start-2 row-start-1 justify-self-end lg:col-auto lg:row-auto lg:justify-self-stretch",
  remaining: "col-start-2 row-start-2 justify-self-end lg:col-auto lg:row-auto lg:justify-self-stretch",
  action: "col-span-2 row-start-4 mt-2 lg:col-auto lg:row-auto lg:mt-0 lg:flex lg:justify-end",
};

const CHIP = "inline-flex h-[26px] items-center whitespace-nowrap rounded-full px-2.5 text-xs font-bold";
const STATUS_CHIPS: Record<Exclude<ReportRequestStatus, "QUEUED" | "RUNNING">, string> = {
  READY: `${CHIP} bg-success-100 text-success-800`,
  FAILED: `${CHIP} bg-danger-100 text-danger-700`,
  EXPIRED: `${CHIP} bg-neutral-100 text-neutral-600`,
};

// "Danas 09:41" today, otherwise the date and time.
const requestedAt = (iso: string, t: TFunction) =>
  daysFromToday(toDateInput(new Date(iso))) === 0
    ? t("reports.requested.today", { time: formatClock(iso) })
    : formatDateTime(iso);

// "~ 20 s", or minutes from 90 s up.
const timeLeft = (seconds: number, t: TFunction) =>
  seconds >= 90
    ? t("reports.requested.minutesLeft", { count: Math.ceil(seconds / 60) })
    : t("reports.requested.secondsLeft", { count: Math.max(1, seconds) });

// "Zatraženi izvještaji" (design/reports/reports.html): the user's last 25 requests, newest first.
// While a report is generated its status is a progress bar with the percent and the estimated time
// left; then "Spremno" with a filled "Preuzmi", "Greška" with "Ponovi" (the same report and period
// again), or "Istekao" after 7 days with "Preuzmi" disabled. One DOM for every width (see GRID and
// PLACE); the column headers stay for screen readers below lg.
function RequestedReports({ requests, error, titleOf, busyId, onDownload, onRetry }: RequestedReportsProps) {
  const { t } = useTranslation();

  const actionButton = (request: ReportRequest, label: string) => {
    const busy = busyId === request.id;
    if (request.status === "READY") {
      return (
        <button
          type="button"
          onClick={() => onDownload(request)}
          disabled={busy}
          aria-label={t("reports.requested.downloadLabel", { report: label, period: formatPeriod(request.from, request.to) })}
          className={`${PRIMARY_BUTTON} w-full lg:w-auto`}
        >
          <Download className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          {t("reports.requested.downloadButton")}
        </button>
      );
    }
    if (request.status === "FAILED") {
      return (
        <button
          type="button"
          onClick={() => onRetry(request)}
          disabled={busy}
          aria-label={t("reports.requested.retryLabel", { report: label, period: formatPeriod(request.from, request.to) })}
          className={`${OUTLINE_BUTTON} w-full disabled:cursor-not-allowed disabled:opacity-60 lg:w-auto`}
        >
          <RotateCcw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          {t("reports.requested.retry")}
        </button>
      );
    }
    return (
      <button
        type="button"
        disabled
        aria-label={t("reports.requested.downloadLabel", { report: label, period: formatPeriod(request.from, request.to) })}
        className={`${DISABLED_BUTTON} w-full lg:w-auto`}
      >
        <Download className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        {t("reports.requested.downloadButton")}
      </button>
    );
  };

  const statusCell = (request: ReportRequest, label: string) => {
    if (isGenerating(request)) {
      return (
        <div className="flex w-32 items-center gap-2.5 lg:w-auto">
          <div
            role="progressbar"
            aria-label={t("reports.requested.progressLabel", { report: label })}
            aria-valuenow={request.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-200"
          >
            <div
              className="h-full rounded-full bg-brand-600 transition-[width] duration-500"
              style={{ width: `${request.progress}%` }}
            />
          </div>
          <span className="min-w-[38px] text-[13px] font-bold text-brand-800">{request.progress}%</span>
        </div>
      );
    }
    const status = request.status as keyof typeof STATUS_CHIPS;
    return <span className={STATUS_CHIPS[status]}>{t(`reports.requested.statuses.${status}`)}</span>;
  };

  return (
    <section aria-labelledby="requested-reports-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <FilePlus2 className="h-[22px] w-[22px] shrink-0 self-center text-brand-800" strokeWidth={1.8} aria-hidden="true" />
        <h2 id="requested-reports-title" className="text-xl font-extrabold text-neutral-900">
          {t("reports.requested.title")}
        </h2>
        <span className="text-[13px] text-neutral-600">{t("reports.requested.hint")}</span>
      </div>

      {error ? (
        <EmptyCard icon={CloudOff} title={t("common.loadErrorTitle")} text={t("common.loadErrorSubtitle")} testId="requested-reports-error" />
      ) : requests.length === 0 ? (
        <EmptyCard icon={FileText} title={t("reports.requested.empty")} testId="requested-reports-empty" />
      ) : (
        <div className={REPORT_CARD}>
          <div role="table" aria-labelledby="requested-reports-title">
            <div role="row" className={`sr-only lg:not-sr-only lg:grid ${GRID} border-b border-[#EEEDEB] px-6 py-3 ${HEADER_ROW}`}>
              <span role="columnheader">{t("reports.requested.name")}</span>
              <span role="columnheader">{t("reports.requested.period")}</span>
              <span role="columnheader">{t("reports.requested.requestedAt")}</span>
              <span role="columnheader">{t("reports.requested.status")}</span>
              <span role="columnheader">{t("reports.requested.remaining")}</span>
              <span role="columnheader" className="text-right">
                {t("reports.requested.download")}
              </span>
            </div>
            {requests.map((request) => {
              const label = titleOf(request);
              const generating = isGenerating(request);
              const left = generating && request.estimated_seconds !== null ? timeLeft(request.estimated_seconds, t) : null;
              return (
                <div
                  key={request.id}
                  role="row"
                  data-testid={`requested-report-${request.id}`}
                  data-status={request.status}
                  className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-b border-neutral-100 px-4 py-4 transition-colors last:border-b-0 hover:bg-neutral-50 sm:px-5 lg:px-6 lg:py-3.5 ${GRID}`}
                >
                  <span role="cell" className={`${PLACE.name} min-w-0 text-sm font-bold text-neutral-900`}>
                    {label}
                  </span>
                  <span role="cell" className={`${PLACE.period} text-sm text-neutral-700`}>
                    {formatPeriod(request.from, request.to)}
                  </span>
                  <span role="cell" className={`${PLACE.requested} text-sm text-neutral-700`}>
                    <span className="text-neutral-600 lg:hidden" aria-hidden="true">
                      {t("reports.requested.requestedAt")}:{" "}
                    </span>
                    {requestedAt(request.requested_at, t)}
                  </span>
                  <span role="cell" className={PLACE.status}>
                    {statusCell(request, label)}
                  </span>
                  <span
                    role="cell"
                    className={`${PLACE.remaining} text-sm text-neutral-600 ${left ? "" : "hidden lg:block"}`}
                  >
                    {left ?? (
                      <>
                        <span aria-hidden="true">—</span>
                        <span className="sr-only">{t("reports.requested.noTimeLeft")}</span>
                      </>
                    )}
                  </span>
                  <span role="cell" className={PLACE.action}>
                    {actionButton(request, label)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

export default RequestedReports;
