import { useTranslation } from "react-i18next";
import { FilePlus2, List } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import ReportInfoTip from "./ReportInfoTip.js";
import { HEADER_ROW, OUTLINE_BUTTON, REPORT_CARD } from "./reportStyles.js";

export interface AvailableReport {
  id: string;
  icon: LucideIcon;
  title: string;
  description: string;
  columns: string;
}

interface AvailableReportsProps {
  reports: AvailableReport[];
  onRequest: (report: AvailableReport) => void;
}

// From md up: Naziv / Format / Zahtjev.
const GRID = "md:grid md:grid-cols-[minmax(0,1fr)_100px_minmax(150px,1fr)] md:items-center md:gap-4";

// "Dostupni izvještaji" (design/reports/reports.html): a table of the reports the role has, each with
// its icon, name and info button, the CSV chip and "Zatraži", which opens the request dialog. One
// DOM for every width: from md up the rows are a grid under the column headers; below md each row is
// a card (the name and the chip on top, a full-width "Zatraži" under them) and the headers stay for
// screen readers only.
function AvailableReports({ reports, onRequest }: AvailableReportsProps) {
  const { t } = useTranslation();

  return (
    <section aria-labelledby="available-reports-title" className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <List className="h-[22px] w-[22px] shrink-0 text-brand-800" strokeWidth={1.8} aria-hidden="true" />
        <h2 id="available-reports-title" className="text-xl font-extrabold text-neutral-900">
          {t("reports.available.title")}
        </h2>
      </div>
      <div className={REPORT_CARD}>
        <div role="table" aria-labelledby="available-reports-title">
          <div role="row" className={`sr-only md:not-sr-only ${GRID} border-b border-[#EEEDEB] px-6 py-3 ${HEADER_ROW}`}>
            <span role="columnheader">{t("reports.available.name")}</span>
            <span role="columnheader" className="text-center">
              {t("reports.available.format")}
            </span>
            <span role="columnheader" className="text-right">
              {t("reports.available.request")}
            </span>
          </div>
          {reports.map((report) => (
            <div
              key={report.id}
              role="row"
              data-testid={`available-report-${report.id}`}
              className={`flex flex-col gap-3 border-b border-neutral-100 px-4 py-4 transition-colors last:border-b-0 hover:bg-neutral-50 sm:px-5 md:px-6 ${GRID}`}
            >
              <div className="flex items-center justify-between gap-3 md:contents">
                <span role="cell" className="relative flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-800">
                    <report.icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 text-[15px] font-bold text-neutral-900">{report.title}</span>
                  <ReportInfoTip report={report.title} description={report.description} columns={report.columns} />
                </span>
                <span role="cell" className="flex shrink-0 justify-center">
                  <span className="inline-flex h-6 items-center rounded-full bg-neutral-100 px-2.5 text-xs font-bold text-neutral-700">
                    CSV
                  </span>
                </span>
              </div>
              <span role="cell" className="flex md:justify-end">
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-label={t("reports.available.requestLabel", { report: report.title })}
                  onClick={() => onRequest(report)}
                  className={`${OUTLINE_BUTTON} w-full md:w-auto`}
                >
                  <FilePlus2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  {t("reports.available.requestButton")}
                </button>
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default AvailableReports;
