import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Bookmark, FileSpreadsheet, Info } from "lucide-react";
import { FormCard } from "../form/FormCard.js";
import { FOCUS_RING } from "../form/cardFormStyles.js";
import { useTooltip } from "../common/InfoTooltip.js";
import TemplatePicker from "./TemplatePicker.js";
import { MAX_CSV_ROWS, MAX_CSV_SIZE_MB } from "../../utils/productCsv.js";
import type { ProductTemplate } from "../../types/index.js";

interface QuickEntryCardProps {
  // null while they load.
  templates: ProductTemplate[] | null;
  appliedTemplateId: number | null;
  onApply: (template: ProductTemplate) => void;
  onDelete: (template: ProductTemplate) => void;
}

// "Šta je CSV uvoz?": an ⓘ button whose white card (role="tooltip") explains the import. It opens
// on hover, focus and tap; Escape, a tap outside, leaving or blurring the button closes it (useTooltip).
function CsvHelp() {
  const { t } = useTranslation();
  const { buttonRef, cardId, open, buttonProps } = useTooltip();
  const list = (keys: string[]) => (
    <ul className="mt-1.5 flex flex-col gap-1.5">
      {keys.map((key) => (
        <li key={key} className="flex gap-2">
          <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-800" />
          <span>{t(key, { rows: MAX_CSV_ROWS, size: MAX_CSV_SIZE_MB })}</span>
        </li>
      ))}
    </ul>
  );

  return (
    // Below sm the card is placed against the row (QuickEntryCard), so it never leaves the screen.
    <div className="sm:relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={t("quickEntry.csvHelp.title")}
        {...buttonProps}
        className={`flex h-11 w-11 cursor-help items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-700 transition-colors hover:border-brand-200 hover:bg-brand-50 ${FOCUS_RING}`}
      >
        <Info className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
      <div
        id={cardId}
        role="tooltip"
        data-testid="csv-help"
        data-open={open}
        className={`pointer-events-none absolute top-[calc(100%+8px)] right-0 z-30 w-[min(380px,calc(100vw-32px))] rounded-2xl border border-[#EEEDEB] bg-white px-5 py-[18px] text-left text-[13px] leading-normal text-neutral-900 shadow-[0_14px_40px_rgba(28,25,23,0.14)] transition-opacity duration-150 ${
          open ? "visible opacity-100" : "invisible opacity-0"
        }`}
      >
        <p className="mb-2 text-[15px] font-extrabold">{t("quickEntry.csvHelp.title")}</p>
        <p>{t("quickEntry.csvHelp.intro")}</p>
        <p className="mt-3 text-[11px] font-extrabold tracking-[0.06em] text-brand-800 uppercase">
          {t("quickEntry.csvHelp.howTitle")}
        </p>
        {list(["quickEntry.csvHelp.how1", "quickEntry.csvHelp.how2", "quickEntry.csvHelp.how3"])}
        <p className="mt-3 text-[11px] font-extrabold tracking-[0.06em] text-brand-800 uppercase">
          {t("quickEntry.csvHelp.goodTitle")}
        </p>
        {list(["quickEntry.csvHelp.good1", "quickEntry.csvHelp.good2", "quickEntry.csvHelp.good3"])}
      </div>
    </div>
  );
}

// "Brzi unos", the first card of Add product (design/add-product/): the template picker, "ili",
// "Uvezi iz CSV-a" (the import page) and the CSV help. The row wraps on narrow screens.
function QuickEntryCard({ templates, appliedTemplateId, onApply, onDelete }: QuickEntryCardProps) {
  const { t } = useTranslation();
  return (
    <FormCard icon={Bookmark} title={t("quickEntry.title")} description={t("quickEntry.subtitle")} testId="quick-entry">
      <div className="relative flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <TemplatePicker templates={templates} appliedId={appliedTemplateId} onApply={onApply} onDelete={onDelete} />
        <span className="text-sm text-neutral-600">{t("quickEntry.or")}</span>
        <div className="flex items-center gap-2.5">
          <Link
            to="/import-products"
            className={`inline-flex h-12 items-center gap-2 rounded-full border-[1.5px] border-brand-800 bg-white px-[18px] text-[15px] font-bold text-brand-800 transition-colors hover:bg-brand-50 ${FOCUS_RING}`}
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            {t("importProducts.link")}
          </Link>
          <CsvHelp />
        </div>
      </div>
    </FormCard>
  );
}

export default QuickEntryCard;
