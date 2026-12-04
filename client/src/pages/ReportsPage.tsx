import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { FileChartColumn, Leaf, Receipt } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import api, { apiErrorMessage } from "../api/axios.js";
import { useAuth } from "../context/AuthContext.js";
import { useLiveEvents } from "../context/LiveEventsContext.js";
import LoadingSpinner from "../components/LoadingSpinner.js";
import { FOOTER_INFO_LINKS } from "../components/Footer.js";
import AvailableReports, { type AvailableReport } from "../components/reports/AvailableReports.js";
import RequestedReports from "../components/reports/RequestedReports.js";
import RequestReportDialog from "../components/reports/RequestReportDialog.js";
import { readError, saveFile } from "../utils/reportDownload.js";
import { REPORT_POLL_MS, isGenerating } from "../utils/reportRequests.js";
import type { ReportRequest } from "../types/index.js";

// A new report needs its type on the server (REPORT_TYPES in services/reports.ts), an entry here and
// its i18n keys (reports.items.<id>.<store|restaurant>).
const REPORTS: { id: ReportRequest["type"]; icon: LucideIcon }[] = [
  { id: "sales", icon: Receipt },
  { id: "impact", icon: Leaf },
];

// "Trebate neki drugi izvještaj? Javite nam" goes where the footer's "Podrška" goes (no page yet).
const SUPPORT_HREF = FOOTER_INFO_LINKS.find((link) => link.key === "support")?.href;

// The Reports page of a store or restaurant (design/reports/): the reports it can request, each
// opening the request dialog, and the requests it made (the last 25), which are generated in the
// background and downloaded from the list. The list loads again on the live event `report` (a
// report is ready or failed) and every REPORT_POLL_MS while one is generated, so the progress moves
// without reloading the page.
function ReportsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const role = user?.role === "STORE" ? "store" : "restaurant";
  const [requests, setRequests] = useState<ReportRequest[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [dialogReport, setDialogReport] = useState<AvailableReport | null>(null);
  // Only the latest load may set the list: one that started before the user's own change (a new
  // request put on top) would bring the old list back.
  const loadSeq = useRef(0);
  // A failed reload keeps the list that is shown; only a first load that fails shows the error.
  const listShown = useRef(false);
  useEffect(() => {
    listShown.current = requests !== null;
  }, [requests]);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    try {
      const response = await api.get("/reports/requests");
      if (seq !== loadSeq.current) return;
      setRequests(response.data.requests);
      setLoadError(false);
    } catch (err) {
      console.error("Error loading report requests:", err);
      if (seq === loadSeq.current && !listShown.current) setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useLiveEvents((event) => {
    if (event.kind === "report" || event.kind === "resync") void load();
  });

  const generating = requests?.some(isGenerating) ?? false;
  useEffect(() => {
    if (!generating) return;
    const timer = setInterval(() => void load(), REPORT_POLL_MS);
    return () => clearInterval(timer);
  }, [generating, load]);

  const addRequest = (request: ReportRequest) => {
    loadSeq.current += 1;
    setRequests((current) => [request, ...(current ?? []).filter((item) => item.id !== request.id)]);
    setLoadError(false);
  };

  const titleOf = (type: ReportRequest["type"]) => t(`reports.items.${type}.${role}.title`);

  const download = async (request: ReportRequest) => {
    setBusyId(request.id);
    try {
      const response = await api.get(`/reports/requests/${request.id}/download`, { responseType: "blob" });
      saveFile(response.data, request.file_name);
    } catch (err) {
      toast.error((await readError(err)) || t("reports.downloadError"));
      // It may have expired meanwhile.
      void load();
    } finally {
      setBusyId(null);
    }
  };

  const retry = async (request: ReportRequest) => {
    setBusyId(request.id);
    try {
      const response = await api.post(`/reports/requests/${request.id}/retry`);
      addRequest(response.data.request);
    } catch (err) {
      toast.error(apiErrorMessage(err) || t("reports.dialog.error"));
    } finally {
      setBusyId(null);
    }
  };

  const reports: AvailableReport[] = REPORTS.map(({ id, icon }) => ({
    id,
    icon,
    title: titleOf(id),
    description: t(`reports.items.${id}.${role}.description`),
    columns: t(`reports.items.${id}.${role}.columns`),
  }));

  return (
    <div className="mx-auto flex w-full max-w-[1136px] flex-col gap-7 pb-16 font-jakarta">
      <header className="flex flex-wrap items-center gap-4">
        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-800">
          <FileChartColumn className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-[1_1_320px]">
          <h1 className="text-[28px] font-extrabold tracking-[-0.02em] text-neutral-900">{t("reports.title")}</h1>
          <p className="mt-1 text-[15px] text-neutral-600">{t("reports.subtitle")}</p>
        </div>
      </header>

      <AvailableReports reports={reports} onRequest={setDialogReport} />

      {requests === null && !loadError ? (
        <LoadingSpinner />
      ) : (
        <RequestedReports
          requests={requests ?? []}
          error={loadError}
          titleOf={(request) => titleOf(request.type)}
          busyId={busyId}
          onDownload={download}
          onRetry={retry}
        />
      )}

      <p className="text-center text-sm text-neutral-600">
        {t("reports.moreReports")}{" "}
        <a
          href={SUPPORT_HREF ?? "#"}
          onClick={(event: MouseEvent<HTMLAnchorElement>) => {
            if (!SUPPORT_HREF) event.preventDefault();
          }}
          className="font-bold text-brand-800 underline underline-offset-2 hover:text-brand-900 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
        >
          {t("reports.contactUs")}
        </a>
      </p>

      {dialogReport && (
        <RequestReportDialog report={dialogReport} onClose={() => setDialogReport(null)} onRequested={addRequest} />
      )}
    </div>
  );
}

export default ReportsPage;
