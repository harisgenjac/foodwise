import { useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { FilePlus2, X } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import DateInput from "../form/DateInput.js";
import Modal, { ModalBody, ModalFooter, ModalHeader, modalFormStyle } from "../product/Modal.js";
import { useReportPeriod } from "./ReportPeriodPicker.js";
import { GHOST_BUTTON, PRIMARY_BUTTON } from "./reportStyles.js";
import { PRESETS, formatPeriod } from "../../utils/reportPeriods.js";
import type { ReportRequest } from "../../types/index.js";

interface RequestReportDialogProps {
  report: { id: string; title: string };
  onClose: () => void;
  // The new request (QUEUED), for the top of the list.
  onRequested: (request: ReportRequest) => void;
}

const PILL =
  "h-11 cursor-pointer rounded-full border px-4 text-sm font-bold transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";

// "Zatraži izvještaj" (design/reports/reports-request-dialog.html): the report's name, the period
// pills (Prošli mjesec first chosen), the Od / Do dates only for Prilagođeno, the chosen range with
// the rules under it, and POST /reports/requests. The period follows useReportPeriod (at most a year,
// Do not before Od). After sending, the dialog closes and the page puts the new row on top; a
// server error stays in the dialog. Modal traps the focus, closes on Escape and returns the focus to
// the "Zatraži" that opened it; below sm it spans the screen but for the page's gutter.
function RequestReportDialog({ report, onClose, onRequested }: RequestReportDialogProps) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const periodLabelId = useId();
  const { preset, period, choosePreset, changeDate, valid } = useReportPeriod("lastMonth");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await api.post("/reports/requests", {
        type: report.id,
        from: period.from,
        to: period.to,
        lang: i18n.language === "en" ? "en" : "bs",
      });
      onRequested(response.data.request);
      onClose();
    } catch (err) {
      console.error(err);
      setError(apiErrorMessage(err) || t("reports.dialog.error"));
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} labelledBy={titleId} widthClassName="max-w-[520px]">
      <ModalHeader className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="text-xl font-extrabold text-neutral-900">
            {t("reports.dialog.title")}
          </h2>
          <p className="mt-0.5 text-sm text-neutral-600">{report.title}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("reports.dialog.close")}
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-900 transition-colors hover:bg-brand-50 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </ModalHeader>
      <form onSubmit={submit} className={modalFormStyle} noValidate>
        <ModalBody className="flex flex-col gap-[18px]">
          <div>
            <p id={periodLabelId} className="mb-2 text-sm font-semibold text-neutral-900">
              {t("reports.dialog.period")}
            </p>
            <div role="group" aria-labelledby={periodLabelId} className="flex flex-wrap gap-2">
              {[...PRESETS, "custom" as const].map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={preset === key}
                  onClick={() => choosePreset(key)}
                  className={`${PILL} ${
                    preset === key
                      ? "border-brand-800 bg-brand-800 text-white"
                      : "border-neutral-200 bg-white text-neutral-900 hover:border-brand-800"
                  }`}
                >
                  {t(`reports.presets.${key}`)}
                </button>
              ))}
            </div>
          </div>
          {preset === "custom" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <DateInput
                label={t("reports.from")}
                value={period.from}
                max={period.to || undefined}
                onChange={(value) => changeDate("from", value)}
              />
              <DateInput
                label={t("reports.to")}
                value={period.to}
                min={period.from || undefined}
                onChange={(value) => changeDate("to", value)}
                error={valid ? undefined : t("reports.invalidPeriod")}
              />
            </div>
          )}
          <p data-testid="report-period-summary" className="text-[13px] text-neutral-600">
            {valid ? t("reports.dialog.summary", { period: formatPeriod(period.from, period.to) }) : t("reports.dialog.rules")}
          </p>
          {error && (
            <p
              role="alert"
              data-testid="report-request-error"
              className="rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-sm font-semibold text-danger-700"
            >
              {error}
            </p>
          )}
        </ModalBody>
        <ModalFooter className="flex-wrap justify-end">
          <button type="button" onClick={onClose} className={`${GHOST_BUTTON} flex-1 sm:flex-none`}>
            {t("reports.dialog.cancel")}
          </button>
          <button type="submit" disabled={!valid || busy} className={`${PRIMARY_BUTTON} flex-1 sm:flex-none`}>
            <FilePlus2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            {t("reports.dialog.submit")}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

export default RequestReportDialog;
