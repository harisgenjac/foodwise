import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type { LucideIcon } from "lucide-react";
import { Info, Lock, Send } from "lucide-react";
import { FOCUS_RING } from "./cardFormStyles.js";
import { useTooltip } from "../common/InfoTooltip.js";
import { useAppConfig } from "../../hooks/useAppConfig.js";

// How a new account gets in: an invitation email with a link to set their own password (the
// default), or a temporary password the creator passes on (for users without email access). Used
// when an admin creates a user or a company, and when a headquarters creates a branch.
// On the demo site no email goes out, so only the temporary password is offered (the server
// refuses an invitation there).
export type SignInMethod = "INVITE" | "PASSWORD";

const METHOD_ICONS: Record<SignInMethod, LucideIcon> = { INVITE: Send, PASSWORD: Lock };

// The form's chosen method: an invitation by default, a temporary password on the demo site.
export function useSignInMethod() {
  const { demoMode } = useAppConfig();
  const [method, setMethod] = useState<SignInMethod>("INVITE");
  useEffect(() => {
    if (demoMode) setMethod("PASSWORD");
  }, [demoMode]);
  return [method, setMethod] as const;
}

interface SignInMethodPickerProps {
  value: SignInMethod;
  onChange: (method: SignInMethod) => void;
  // The visible group label; without it the group is labelled for screen readers only.
  legend?: string;
  // Where the options' title and description live (`${textKey}.INVITE.title`, ...).
  textKey?: string;
}

interface MethodOptionProps {
  code: SignInMethod;
  selected: boolean;
  // Shown but not selectable on the demo site, with the white "not available" tooltip.
  locked: boolean;
  textKey: string;
  onSelect: () => void;
}

function MethodOption({ code, selected, locked, textKey, onSelect }: MethodOptionProps) {
  const { t } = useTranslation();
  const { buttonRef, cardId, open, buttonProps } = useTooltip();
  const Icon = METHOD_ICONS[code];
  return (
    <span className="relative flex">
      <button
        ref={buttonRef}
        type="button"
        role="radio"
        aria-checked={selected}
        {...(locked && {
          "aria-disabled": true,
          "aria-describedby": cardId,
          onMouseEnter: buttonProps.onMouseEnter,
          onMouseLeave: buttonProps.onMouseLeave,
          onFocus: buttonProps.onFocus,
          onBlur: buttonProps.onBlur,
        })}
        onClick={locked ? buttonProps.onClick : onSelect}
        className={`flex min-h-11 w-full items-start gap-3 rounded-2xl p-4 text-left transition-colors ${FOCUS_RING} ${
          locked
            ? "cursor-not-allowed border border-neutral-200 bg-white opacity-60"
            : selected
              ? "cursor-pointer border-2 border-brand-800 bg-brand-50"
              : "cursor-pointer border border-neutral-200 bg-white hover:border-brand-200"
        }`}
      >
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            selected ? "bg-brand-100 text-brand-800" : "bg-neutral-100 text-neutral-600"
          }`}
        >
          <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <span>
          <span className="block text-[15px] font-extrabold text-neutral-900">{t(`${textKey}.${code}.title`)}</span>
          <span className="mt-0.5 block text-[13px] text-neutral-600">{t(`${textKey}.${code}.description`)}</span>
        </span>
      </button>
      {locked && (
        <span
          id={cardId}
          role="tooltip"
          data-open={open}
          className={`pointer-events-none absolute top-[calc(100%+8px)] left-0 z-30 whitespace-nowrap rounded-full border border-[#EEEDEB] bg-white px-3 py-1.5 text-[13px] font-semibold text-neutral-900 shadow-[0_14px_40px_rgba(28,25,23,0.14)] ${
            open ? "block" : "hidden"
          }`}
        >
          {t("demo.notAvailable")}
        </span>
      )}
    </span>
  );
}

// The two options as selectable cards (design/company/company-new-branch.html): a 40 px icon tile,
// the bold title and a line under it; the chosen one has the green border and background.
function SignInMethodPicker({ value, onChange, legend, textKey = "admin.createUser.methods" }: SignInMethodPickerProps) {
  const { t } = useTranslation();
  const { demoMode } = useAppConfig();
  const legendId = useId();
  return (
    <div className="mt-1">
      {legend && (
        <p id={legendId} className="mb-2.5 text-sm font-bold text-neutral-900">
          {legend}
        </p>
      )}
      <div
        role="radiogroup"
        {...(legend ? { "aria-labelledby": legendId } : { "aria-label": t("admin.createUser.methodSection") })}
        className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${legend ? "" : "mt-4"}`}
      >
        {(["INVITE", "PASSWORD"] as const).map((code) => (
          <MethodOption
            key={code}
            code={code}
            selected={value === code}
            locked={demoMode && code === "INVITE"}
            textKey={textKey}
            onSelect={() => onChange(code)}
          />
        ))}
      </div>
      {demoMode && (
        <p className="mt-2.5 flex items-start gap-2 text-[13px] text-neutral-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {t("demo.noEmail")}
        </p>
      )}
    </div>
  );
}

export default SignInMethodPicker;
