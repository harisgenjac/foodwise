import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Lock } from "lucide-react";
import { useTooltip } from "./InfoTooltip.js";

interface DemoLockButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  // True for an action the demo site does not allow (see isProtectedDemoAccount).
  locked: boolean;
  // Which edge of the button the tooltip lines up with.
  align?: "start" | "end";
  children: ReactNode;
}

// A button that, when `locked`, stays visible but does nothing: aria-disabled (not `disabled`, so
// it can still be focused and hovered), dimmed, with the app's white tooltip "Nije dostupno u demo
// verziji." on hover, keyboard focus and tap. Unlocked it is the plain button.
function DemoLockButton({ locked, align = "start", children, className = "", onClick, disabled, ...props }: DemoLockButtonProps) {
  const { t } = useTranslation();
  const { buttonRef, cardId, open, buttonProps } = useTooltip();
  if (!locked) {
    return (
      <button type="button" {...props} disabled={disabled} onClick={onClick} className={className}>
        {children}
      </button>
    );
  }
  return (
    <span className="relative inline-flex">
      <button
        ref={buttonRef}
        {...props}
        // Never a submit button while locked.
        type="button"
        aria-disabled="true"
        aria-describedby={cardId}
        onMouseEnter={buttonProps.onMouseEnter}
        onMouseLeave={buttonProps.onMouseLeave}
        onFocus={buttonProps.onFocus}
        onBlur={buttonProps.onBlur}
        onClick={buttonProps.onClick}
        className={`${className} cursor-not-allowed! opacity-60`}
      >
        {children}
      </button>
      <span
        id={cardId}
        role="tooltip"
        data-open={open}
        className={`pointer-events-none absolute top-[calc(100%+8px)] z-30 whitespace-nowrap rounded-full border border-[#EEEDEB] bg-white px-3 py-1.5 text-[13px] font-semibold text-neutral-900 shadow-[0_14px_40px_rgba(28,25,23,0.14)] ${
          align === "end" ? "right-0" : "left-0"
        } ${open ? "block" : "hidden"}`}
      >
        {t("demo.notAvailable")}
      </span>
    </span>
  );
}

export default DemoLockButton;

// In place of a form section the demo site does not allow (e.g. a seeded demo account's password):
// a quiet line with a lock.
export function DemoLockNote() {
  const { t } = useTranslation();
  return (
    <p className="flex items-center gap-2 rounded-xl border border-[#EEEDEB] bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-700">
      <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
      {t("demo.notAvailable")}
    </p>
  );
}
