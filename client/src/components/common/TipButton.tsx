import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useTooltip } from "./InfoTooltip.js";

interface TipButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> {
  // The button's accessible name, and the tooltip's text when there is no `tip`.
  label: string;
  // A longer explanation in a white card (e.g. the logo's image rules), linked with aria-describedby.
  tip?: ReactNode;
  // Which edge of the button the tooltip lines up with.
  align?: "start" | "center" | "end";
  children: ReactNode;
}

const ALIGN = {
  start: "left-0",
  center: "left-1/2 -translate-x-1/2",
  end: "right-0",
} as const;

// A button whose only content is an icon (or a picture), with the app's white tooltip under it on
// hover and keyboard focus (design/company/: Nazad, Sačuvaj, the logo, Deaktiviraj). The label
// names the button; a plain tooltip repeats it for sighted users only, a `tip` card describes it.
// Escape, a tap outside, leaving or blurring hides it (useTooltip, one open at a time).
function TipButton({ label, tip, align = "end", children, className = "", onMouseEnter, onMouseLeave, onFocus, onBlur, ...props }: TipButtonProps) {
  const { buttonRef, cardId, open, buttonProps } = useTooltip();
  return (
    <span className="relative inline-flex">
      <button
        ref={buttonRef}
        type="button"
        {...props}
        aria-label={label}
        aria-describedby={tip ? cardId : undefined}
        onMouseEnter={(event) => {
          buttonProps.onMouseEnter();
          onMouseEnter?.(event);
        }}
        onMouseLeave={(event) => {
          buttonProps.onMouseLeave();
          onMouseLeave?.(event);
        }}
        onFocus={(event) => {
          buttonProps.onFocus();
          onFocus?.(event);
        }}
        onBlur={(event) => {
          buttonProps.onBlur();
          onBlur?.(event);
        }}
        className={className}
      >
        {children}
      </button>
      <span
        id={cardId}
        role="tooltip"
        aria-hidden={tip ? undefined : true}
        data-open={open}
        className={`pointer-events-none absolute top-[calc(100%+8px)] z-30 border border-[#EEEDEB] bg-white text-[13px] leading-normal text-neutral-900 shadow-[0_14px_40px_rgba(28,25,23,0.14)] ${ALIGN[align]} ${
          tip
            ? "w-[min(280px,calc(100vw-32px))] rounded-[14px] px-4 py-3.5 text-left font-medium"
            : "rounded-full px-3 py-1.5 font-semibold whitespace-nowrap"
        } ${open ? "block" : "hidden"}`}
      >
        {tip ?? label}
      </span>
    </span>
  );
}

export default TipButton;
