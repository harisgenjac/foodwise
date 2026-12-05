import { useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, FilePlus2, Store } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import DateInput from "../form/DateInput.js";
import { FILTER_SELECT_CLASS } from "../filters/SortField.js";
import Modal, { ModalBody, ModalFooter, modalFormStyle } from "../product/Modal.js";
import { DIALOG_BODY, DIALOG_CANCEL, DIALOG_FOOTER, DIALOG_PRIMARY, DialogHeading } from "../common/dialog.js";
import { useReportPeriod } from "./reportPeriod.js";
import { PRESETS, formatPeriod } from "../../utils/reportPeriods.js";
import type { ReportRequest } from "../../types/index.js";

interface RequestReportDialogProps {
  report: { id: string; title: string };
  onClose: () => void;
  // The new request (QUEUED), for the top of the list.
  onRequested: (request: ReportRequest) => void;
  // Where the request goes: /reports/requests (a store or restaurant) or /company/reports/requests.
  endpoint?: string;
  // The headquarters' branches: a "Poslovnica" select (Sve poslovnice or one), sent as branch_id.
  branches?: { id: number; label: string }[];
}

const PILL =
  "h-11 cursor-pointer rounded-full border px-4 text-sm font-bold transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";

// "Zatraži izvještaj" (design/reports/reports-request-dialog.html): the report's name, the period
// pills (Prošli mjesec first chosen), the Od / Do dates only for Prilagođeno, the chosen range with
// the rules under it, for a headquarters the branch (all or one), and POST to `endpoint`. The period follows useReportPeriod (at most a year,
// Do not before Od). After sending, the dialog closes and the page puts the new row on top; a
// server error stays in the dialog. In the shared dialog look (common/dialog). Modal traps the focus,
// closes on Escape and returns the focus to the "Zatraži" that opened it.
function RequestReportDialog({ report, onClose, onRequested, endpoint = "/reports/requests", branches }: RequestReportDialogProps) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const periodLabelId = useId();
  const branchId = useId();
  const [branch, setBranch] = useState("");
  const { preset, period, choosePreset, changeDate, valid } = useReportPeriod("lastMonth");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await api.post(endpoint, {
        type: report.id,
        from: period.from,
        to: period.to,
        lang: i18n.language === "en" ? "en" : "bs",
        ...(branch && { branch_id: Number(branch) }),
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
      <DialogHeading id={titleId} icon={FilePlus2} tone="success" title={t("reports.dialog.title")} subtitle={report.title} />
      <form onSubmit={submit} className={modalFormStyle} noValidate>
        <ModalBody className={`${DIALOG_BODY} flex flex-col gap-[18px]`}>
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
          {branches && (
            <div>
              <label htmlFor={branchId} className="mb-2 block text-sm font-semibold text-neutral-900">
                {t("company.reports.branch")}
              </label>
              <span className="relative block">
                <Store className="pointer-events-none absolute top-1/2 left-3.5 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500" aria-hidden="true" />
                <select id={branchId} value={branch} onChange={(event) => setBranch(event.target.value)} className={FILTER_SELECT_CLASS}>
                  <option value="">{t("company.reports.allBranches")}</option>
                  {branches.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 h-[18px] w-[18px] -translate-y-1/2 text-neutral-600" aria-hidden="true" />
              </span>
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
        <ModalFooter className={DIALOG_FOOTER}>
          <button type="button" onClick={onClose} className={DIALOG_CANCEL}>
            {t("reports.dialog.cancel")}
          </button>
          <button type="submit" disabled={!valid || busy} className={DIALOG_PRIMARY}>
            <FilePlus2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            {t("reports.dialog.submit")}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

export default RequestReportDialog;
