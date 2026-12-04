import { useLayoutEffect, useRef } from "react";
import { Info } from "lucide-react";
import { useTooltip } from "./InfoTooltip.js";

// The white tooltip card of the app (also CreditRulesTip, the CSV help and ReportInfoTip): white,
// rounded, our border and soft shadow, dark text.
export const TOOLTIP_CARD =
  "rounded-2xl border border-[#EEEDEB] bg-white text-[13px] leading-normal font-medium text-neutral-900 shadow-[0_14px_40px_rgba(28,25,23,0.14)]";

// Keeps a card this far from the screen's edges.
const EDGE_GAP = 8;

interface HintTipProps {
  // The explanation.
  text: string;
  // The ⓘ button's accessible name.
  label: string;
}

// An ⓘ button with a short explanation in the app's white tooltip card (role="tooltip", linked with
// aria-describedby). It opens on hover, keyboard focus and tap; Escape, a tap outside, leaving or
// blurring closes it (useTooltip, one open at a time). The card is centred above the button and
// moved sideways when it would leave the screen.
function HintTip({ text, label }: HintTipProps) {
  const { buttonRef, cardId, open, buttonProps } = useTooltip();
  const cardRef = useRef<HTMLSpanElement>(null);

  // Before paint, shift the open card back inside the viewport (a button near the right edge). A
  // closed card takes no room (hidden), so it never makes a phone page wider.
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    card.style.marginLeft = "0px";
    if (!open) return;
    const rect = card.getBoundingClientRect();
    const right = window.innerWidth - EDGE_GAP;
    const shift = rect.right > right ? right - rect.right : rect.left < EDGE_GAP ? EDGE_GAP - rect.left : 0;
    card.style.marginLeft = `${shift}px`;
  }, [open]);

  return (
    <span className="relative inline-flex">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        {...buttonProps}
        // 24 px to the eye; the ::after widens the tap area to 44 px without moving the layout.
        className="relative flex h-6 w-6 cursor-help items-center justify-center rounded-full text-neutral-500 transition-colors after:absolute after:-inset-2.5 after:content-[''] hover:text-brand-800 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
      >
        <Info className="h-4 w-4" aria-hidden="true" />
      </button>
      <span
        ref={cardRef}
        id={cardId}
        role="tooltip"
        data-open={open}
        className={`${TOOLTIP_CARD} pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-30 w-[min(280px,calc(100vw-16px))] -translate-x-1/2 px-4 py-3 text-left ${open ? "block" : "hidden"}`}
      >
        {text}
      </span>
    </span>
  );
}

export default HintTip;
