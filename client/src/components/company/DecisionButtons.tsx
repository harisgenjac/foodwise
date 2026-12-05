import { useTranslation } from "react-i18next";
import { Check, X } from "lucide-react";

const BUTTON =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-bold transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";

// "Odobri" (a soft green pill) and "Odbij" (a red outlined pill) for a branch's top-up request, on the
// overview's decisions and the Credits page's "Zahtjevi poslovnica".
function DecisionButtons({ onApprove, onReject }: { onApprove: () => void; onReject: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={onApprove} className={`${BUTTON} bg-brand-50 text-brand-800 hover:bg-brand-100`}>
        <Check className="h-4 w-4" aria-hidden="true" />
        {t("company.credits.approve")}
      </button>
      <button type="button" onClick={onReject} className={`${BUTTON} border border-danger-200 bg-white text-danger-700 hover:bg-danger-50`}>
        <X className="h-4 w-4" aria-hidden="true" />
        {t("company.credits.reject")}
      </button>
    </div>
  );
}

export default DecisionButtons;
