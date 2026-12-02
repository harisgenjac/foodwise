import { Trans, useTranslation } from "react-i18next";
import { Info } from "lucide-react";
import { useTooltip } from "../common/InfoTooltip.js";

// Each group of the rules and its bullet keys under credits.page.rules (the texts only describe
// the existing credit rules; <b> marks the bold words).
const GROUPS = [
  { title: "spendTitle", items: ["spend1", "spend2"] },
  { title: "refundTitle", items: ["refund1"] },
  { title: "noRefundTitle", items: ["noRefund1", "noRefund2", "noRefund3"] },
  { title: "expireTitle", items: ["expire1", "expire2"] },
] as const;

// The "i" next to the hero's month (design/credits/credits-rules-tooltip.png): a white card
// (role="tooltip", linked with aria-describedby) with "Pravila za kredite" and four groups. It opens
// on hover, keyboard focus and tap; Escape, a tap outside, leaving or blurring closes it
// (useTooltip). From md up the card hangs under the button; on phones the button's wrapper is not
// positioned, so the card spans the hero's title row and never leaves the screen.
function CreditRulesTip() {
  const { t } = useTranslation();
  const { buttonRef, cardId, open, buttonProps } = useTooltip();

  return (
    <span className="inline-flex md:relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={t("credits.page.rules.title")}
        {...buttonProps}
        className="relative flex h-7 w-7 shrink-0 cursor-help items-center justify-center rounded-full bg-white/[0.12] text-brand-100 transition-colors after:absolute after:-inset-2 after:content-[''] hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
      >
        <Info className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
      </button>
      <span
        id={cardId}
        role="tooltip"
        data-open={open}
        className={`absolute top-[calc(100%+10px)] right-0 left-0 z-30 flex flex-col gap-3.5 rounded-2xl border border-neutral-100 bg-white px-5 py-[18px] text-[13px] leading-normal font-medium text-neutral-900 shadow-[0_12px_32px_rgba(28,25,23,0.18)] transition-opacity duration-150 md:right-auto md:-left-3 md:w-[380px] ${
          open ? "visible opacity-100" : "invisible opacity-0"
        }`}
      >
        <span className="block text-[15px] font-extrabold">{t("credits.page.rules.title")}</span>
        {GROUPS.map((group) => (
          <span key={group.title} className="flex flex-col gap-1.5">
            <span className="block text-xs font-extrabold tracking-[0.04em] text-brand-800 uppercase">
              {t(`credits.page.rules.${group.title}`)}
            </span>
            {group.items.map((item) => (
              <span key={item} className="flex gap-2.5">
                <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-800" />
                <span>
                  <Trans i18nKey={`credits.page.rules.${item}`} components={{ b: <b /> }} />
                </span>
              </span>
            ))}
          </span>
        ))}
      </span>
    </span>
  );
}

export default CreditRulesTip;
