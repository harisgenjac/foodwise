import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import FieldError from "./FieldError.js";
import { CARD, CARD_INPUT, CARD_INVALID, CARD_LABEL, cardRequiredMark } from "./cardFormStyles.js";

interface FormCardProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  testId?: string;
  // Marks the title with the orange asterisk, for a card that is one required choice (role cards).
  required?: boolean;
  children: ReactNode;
}

// One card of a redesigned form (design/add-product/): the 40 px green icon tile, the title (an h2)
// and an optional line under it.
export function FormCard({ icon: Icon, title, description, testId, required = false, children }: FormCardProps) {
  return (
    <section data-testid={testId} className={`flex flex-col gap-4 px-4 py-5 sm:px-6 sm:py-[22px] ${CARD}`}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-800">
          <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className={`min-w-0 ${description ? "" : "pt-2"}`}>
          <h2 className={`text-[17px] leading-tight font-extrabold text-neutral-900 ${required ? cardRequiredMark : ""}`}>{title}</h2>
          {description && <p className="mt-0.5 text-[13px] text-neutral-600">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

// The class of a field in a card: 48 px, room for a leading icon and a suffix, red with an error.
export const cardInputClass = ({
  error,
  icon = false,
  suffix = false,
  extra = "",
}: {
  error?: string | undefined;
  icon?: boolean;
  suffix?: boolean;
  extra?: string;
}) =>
  `${CARD_INPUT} ${icon ? "pl-10" : ""} ${suffix ? "pr-12" : ""} ${extra} ${error ? CARD_INVALID : ""}`;

// The attributes a field in a card needs: its id, required, and the link to its error.
export const cardFieldProps = (id: string, { required = false, error }: { required?: boolean; error?: string | undefined }) => ({
  id,
  "aria-required": required ? true : undefined,
  "aria-invalid": error ? true : undefined,
  "data-invalid": error ? true : undefined,
  "aria-describedby": error ? `${id}-error` : undefined,
});

interface CardFieldProps {
  // The id of the input, select or textarea in `children` (its error is `${id}-error`).
  id: string;
  label: string;
  icon?: LucideIcon;
  suffix?: string;
  required?: boolean;
  error?: string | undefined;
  children: ReactNode;
}

// A labelled field in a card: the bold label with an orange asterisk when required, an optional
// leading icon and suffix inside the field, and the error under it.
export function CardField({ id, label, icon: Icon, suffix, required = false, error, children }: CardFieldProps) {
  return (
    <div>
      <label htmlFor={id} className={`${CARD_LABEL} ${required ? cardRequiredMark : ""}`}>
        {label}
      </label>
      <span className="relative block">
        {Icon && (
          <Icon
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-500"
            strokeWidth={1.8}
            aria-hidden="true"
          />
        )}
        {children}
        {suffix && (
          <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm font-semibold text-neutral-600">
            {suffix}
          </span>
        )}
      </span>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}
