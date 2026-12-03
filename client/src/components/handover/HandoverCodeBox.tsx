import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Hash, QrCode, Search } from "lucide-react";

interface HandoverCodeBoxProps {
  value: string;
  onChange: (value: string) => void;
  // Enter in the field (opens the confirmation of a single matching pickup).
  onSubmit: () => void;
  // Two or more characters typed and no ready order has a code starting with them.
  noMatch: boolean;
}

// "Kod narudžbe" on Predaja (design/handover/): the store types the code the restaurant or the
// courier tells it (uppercase, "#" optional); the page outlines the matching orders. The QR button is
// a placeholder for later. Full width on phones.
function HandoverCodeBox({ value, onChange, onSubmit, noMatch }: HandoverCodeBoxProps) {
  const { t } = useTranslation();
  const inputId = useId();
  const hintId = useId();
  const statusId = useId();

  return (
    <section
      aria-labelledby={`${inputId}-label`}
      className="flex flex-col gap-3 rounded-[20px] border border-[#EEEDEB] bg-white px-4 py-[18px] shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)] sm:px-5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <label id={`${inputId}-label`} htmlFor={inputId} className="flex shrink-0 items-center gap-2 text-[15px] font-extrabold text-neutral-900">
          <Hash className="h-5 w-5 text-brand-800" aria-hidden="true" />
          {t("handover.code.label")}
        </label>
        <div className="relative min-w-0 flex-[1_1_260px]">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500" aria-hidden="true" />
          <input
            id={inputId}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onSubmit();
              }
            }}
            placeholder={t("handover.code.placeholder")}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={8}
            aria-describedby={`${hintId} ${statusId}`}
            data-testid="handover-code-input"
            className="h-[52px] w-full rounded-xl border border-neutral-200 bg-white pr-4 pl-11 text-lg font-extrabold tracking-[0.08em] text-neutral-900 uppercase placeholder:text-neutral-500 focus:border-brand-800 focus:ring-4 focus:ring-brand-100 focus:outline-none"
          />
        </div>
        <button
          type="button"
          disabled
          title={t("handover.code.soon")}
          className="flex h-[52px] w-full shrink-0 cursor-not-allowed items-center justify-center gap-2 rounded-full border border-dashed border-neutral-300 bg-neutral-50 px-[18px] text-sm font-bold text-neutral-600 sm:w-auto"
        >
          <QrCode className="h-[18px] w-[18px]" aria-hidden="true" />
          {t("handover.code.scan")}
        </button>
      </div>
      <div className="space-y-1">
        <p id={hintId} className="text-[13px] text-neutral-600">
          {t("handover.code.hint")}
        </p>
        {/* Always in the page, so screen readers announce the text when it appears. */}
        <p id={statusId} role="status" data-testid="handover-no-match" className="text-sm font-semibold text-danger-700">
          {noMatch ? t("handover.code.noMatch") : ""}
        </p>
      </div>
    </section>
  );
}

export default HandoverCodeBox;
