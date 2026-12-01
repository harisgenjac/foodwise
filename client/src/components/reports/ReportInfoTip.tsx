import { useTranslation } from "react-i18next";
import { Info } from "lucide-react";
import { useTooltip } from "../common/InfoTooltip.js";

interface ReportInfoTipProps {
  report: string;
  description: string;
  columns: string;
}

// The info button next to a report's name (design/reports/reports-info-tooltip.png): a dark card
// (role="tooltip", linked with aria-describedby) with the description and, under "Kolone" in lime, the
// columns. It opens on hover, focus and tap (useTooltip). From md up the card hangs under the button;
// on phones the button's wrapper is not positioned, so the card spans its positioned ancestor (the
// card's title row) and never leaves the screen.
function ReportInfoTip({ report, description, columns }: ReportInfoTipProps) {
  const { t } = useTranslation();
  const { buttonRef, cardId, open, buttonProps } = useTooltip();

  return (
    <span className="inline-flex md:relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={t("reports.available.info", { report })}
        {...buttonProps}
        className="relative flex h-8 w-8 shrink-0 cursor-help items-center justify-center rounded-full text-neutral-500 transition-colors after:absolute after:-inset-1.5 after:content-[''] hover:bg-neutral-100 hover:text-brand-800 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
      >
        <Info className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
      </button>
      <span
        id={cardId}
        role="tooltip"
        data-open={open}
        className={`absolute top-[calc(100%+6px)] right-0 left-0 z-20 block rounded-xl bg-neutral-900 px-3.5 py-3 text-[13px] leading-normal font-normal text-neutral-200 shadow-[0_12px_32px_rgba(28,25,23,0.25)] md:right-auto md:-left-2 md:w-[340px] ${
          open ? "visible opacity-100" : "invisible opacity-0"
        }`}
      >
        <span className="block text-white">{description}</span>
        <span className="mt-2 block font-bold text-lime">{t("reports.available.columns")}</span>
        <span className="block">{columns}</span>
      </span>
    </span>
  );
}

export default ReportInfoTip;
