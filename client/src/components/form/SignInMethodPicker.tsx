import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { LucideIcon } from "lucide-react";
import { Lock, Send } from "lucide-react";
import { FOCUS_RING } from "./cardFormStyles.js";

// How a new account gets in: an invitation email with a link to set their own password (the
// default), or a temporary password the creator passes on (for users without email access). Used
// when an admin creates a user or a company, and when a headquarters creates a branch.
export type SignInMethod = "INVITE" | "PASSWORD";

const METHOD_ICONS: Record<SignInMethod, LucideIcon> = { INVITE: Send, PASSWORD: Lock };

interface SignInMethodPickerProps {
  value: SignInMethod;
  onChange: (method: SignInMethod) => void;
  // The visible group label; without it the group is labelled for screen readers only.
  legend?: string;
  // Where the options' title and description live (`${textKey}.INVITE.title`, ...).
  textKey?: string;
}

// The two options as selectable cards (design/company/company-new-branch.html): a 40 px icon tile,
// the bold title and a line under it; the chosen one has the green border and background.
function SignInMethodPicker({ value, onChange, legend, textKey = "admin.createUser.methods" }: SignInMethodPickerProps) {
  const { t } = useTranslation();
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
        {(["INVITE", "PASSWORD"] as const).map((code) => {
          const Icon = METHOD_ICONS[code];
          const selected = value === code;
          return (
            <button
              key={code}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(code)}
              className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl p-4 text-left transition-colors ${FOCUS_RING} ${
                selected ? "border-2 border-brand-800 bg-brand-50" : "border border-neutral-200 bg-white hover:border-brand-200"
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
          );
        })}
      </div>
    </div>
  );
}

export default SignInMethodPicker;
