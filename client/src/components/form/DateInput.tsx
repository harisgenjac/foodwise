import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CalendarDays } from "lucide-react";
import { inputStyle, invalidStyle, requiredMark } from "./FormField.js";
import FieldError from "./FieldError.js";
import { formatDateTyping, parseDisplayDate } from "../../utils/expiry.js";
import { formatDate } from "../../utils/format.js";
import { CARD_INPUT, CARD_LABEL, cardRequiredMark } from "./cardFormStyles.js";

interface DateInputProps {
  label: string;
  // YYYY-MM-DD, or "" for no date.
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  // The same as FormField's: an asterisk on the label, and a translated message that turns the field red.
  required?: boolean;
  error?: string | undefined;
  // After the typed text has been committed (for useFormValidation's blur).
  onBlur?: () => void;
  // "default": the older form look. "card": the redesigned forms (cardFormStyles: 48 px, bold label,
  // orange asterisk). Both show the date as dd.mm.yyyy.
  variant?: "default" | "card";
  // Locks the field and hides the calendar button (a published product's expiry date).
  disabled?: boolean;
  // The label only for screen readers (a filter field whose purpose the page shows, e.g. Predano's date).
  hideLabel?: boolean;
}

// A date field shown as dd.mm.yyyy. whatever the browser's locale (a native date input follows the
// locale). The text can be typed; the calendar button opens the native picker of a hidden date input.
function DateInput({
  label,
  value,
  onChange,
  min,
  max,
  required = false,
  error,
  onBlur,
  variant = "default",
  disabled = false,
  hideLabel = false,
}: DateInputProps) {
  const { t } = useTranslation();
  const id = useId();
  const errorId = useId();
  const pickerRef = useRef<HTMLInputElement>(null);
  // What the user is typing; null shows the current value.
  const [draft, setDraft] = useState<string | null>(null);
  // min-h-11 and pr-12 leave room for the 44 px calendar button at every width.
  const card = variant === "card";
  const textStyle = card
    ? `${CARD_INPUT} pr-12 disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-500`
    : `${inputStyle.replace("pl-10", "pl-3").replace("pr-3", "pr-12")} min-h-11`;
  // Typed with dots ("04.12.2026"); a saved date shows with the closing dot, which is dropped before
  // comparing (only after a full date, so backspace still removes a typed dot).
  const display = (date: string) => (date ? formatDate(date) : "");
  const typed = (text: string, previous: string) =>
    formatDateTyping(text, previous.replace(/^(\d{2}\.\d{2}\.\d{4})\.$/, "$1").replace(/\./g, "/")).replace(/\//g, ".");
  const shown = draft ?? display(value);

  const commit = () => {
    if (draft === null) return;
    if (draft.trim() === "") {
      if (value) onChange("");
      setDraft(null);
      return;
    }
    // A date typed as "04.12.2026." loses its closing dot first.
    const parsed = parseDisplayDate(draft.trim().replace(/\.$/, ""));
    if (parsed && parsed !== value) onChange(parsed);
    setDraft(null);
  };

  const openPicker = () => {
    const picker = pickerRef.current;
    if (!picker) return;
    try {
      picker.showPicker();
    } catch {
      // Browsers without showPicker (or jsdom) still open the picker on focus and click.
      picker.focus();
      picker.click();
    }
  };

  return (
    <div>
      <label
        htmlFor={id}
        className={hideLabel ? "sr-only" : `${card ? CARD_LABEL : "mb-1.5 block text-sm font-medium text-neutral-700"} ${
          required ? (card ? cardRequiredMark : requiredMark) : ""
        }`}
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          placeholder={t("common.dotDatePlaceholder")}
          value={shown}
          // The number pad has no ".": typed digits are shown as dd.mm.yyyy.
          onChange={(e) => setDraft(typed(e.target.value, shown))}
          disabled={disabled}
          onBlur={() => {
            commit();
            onBlur?.();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
          className={error ? invalidStyle(textStyle) : textStyle}
          {...(required && { "aria-required": true })}
          {...(error && { "aria-invalid": true, "aria-describedby": errorId, "data-invalid": true })}
        />
        {!disabled && (
        <button
          type="button"
          onClick={openPicker}
          // Names the field it opens the calendar for ("Odaberi datum: Datum preuzimanja").
          aria-label={t("common.pickDateFor", { field: label })}
          // A 44 px wide touch target over the field's full height (at least 44 px).
          className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-r-xl text-neutral-500 transition-colors hover:bg-brand-50 hover:text-brand-900 focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-brand-300"
        >
          <CalendarDays className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
        </button>
        )}
        {/* Anchors the native calendar under the field; never focused or read by screen readers. */}
        <input
          ref={pickerRef}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          data-testid="date-picker"
          value={value}
          min={min}
          max={max}
          onChange={(e) => {
            setDraft(null);
            if (e.target.value) onChange(e.target.value);
          }}
          className="pointer-events-none absolute bottom-0 left-0 h-0 w-full opacity-0"
        />
      </div>
      <FieldError id={errorId} message={error} />
    </div>
  );
}

export default DateInput;
