import { useState, type InputHTMLAttributes } from "react";
import { useTranslation } from "react-i18next";
import { Clock } from "lucide-react";
import { formatTimeTyping, parseTimeInput } from "../../utils/expiry.js";

interface TimeInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> {
  // HH:MM (24-hour), or "" for no time.
  value: string;
  // Gets HH:MM once the typed text is a whole time, or "" when the field is cleared.
  onChange: (value: string) => void;
  // The box's look (e.g. CARD_INPUT); the clock icon's room on the left is added.
  className?: string;
}

// A 24-hour time field the same in every browser (a native time input shows AM/PM in some
// locales): the typed digits are masked as HH:MM (formatTimeTyping, the order dialogs' time field),
// with one clock icon. A whole time is sent as it is typed; on blur an unfinished one ("9") is read
// (parseTimeInput) or the field goes back to its value.
function TimeInput({ value, onChange, className = "", onBlur, ...inputProps }: TimeInputProps) {
  const { t } = useTranslation();
  // What the user is typing; null shows the current value.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;

  const commit = () => {
    if (draft === null) return;
    if (draft.trim() === "") {
      if (value) onChange("");
    } else {
      const parsed = parseTimeInput(draft);
      if (parsed && parsed !== value) onChange(parsed);
    }
    setDraft(null);
  };

  return (
    <span className="relative block min-w-0 flex-1">
      <Clock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
      <input
        {...inputProps}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={5}
        placeholder={t("orderForm.timePlaceholder")}
        value={shown}
        onChange={(e) => {
          const next = formatTimeTyping(e.target.value, shown);
          setDraft(next);
          const parsed = next.length === 5 ? parseTimeInput(next) : null;
          if (parsed && parsed !== value) onChange(parsed);
        }}
        onBlur={(e) => {
          commit();
          onBlur?.(e);
        }}
        className={`${className} pl-10 tabular-nums`}
      />
    </span>
  );
}

export default TimeInput;
