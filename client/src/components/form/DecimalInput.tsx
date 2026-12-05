import type { InputHTMLAttributes } from "react";
import { useTranslation } from "react-i18next";
import { normalizeDecimal } from "../../utils/numbers.js";

type DecimalInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange" | "inputMode"> & {
  // The number as the form keeps it and the server takes it: digits and a point ("9.50"), or "".
  value: string;
  onChange: (value: string) => void;
};

// Every quantity, price and value field of the app. It shows the interface language's decimal
// separator (bs "0,5", en "0.5") and takes either while typing; the value stays "0.5"
// (normalizeDecimal: a second separator, a minus or a letter is not taken). A text field with the
// decimal keyboard, since a native number field follows the browser's locale, not the app's, and
// drops a comma ("0,5" became "05").
function DecimalInput({ value, onChange, ...props }: DecimalInputProps) {
  const { i18n } = useTranslation();
  const shown = i18n.language === "en" ? value : value.replace(".", ",");
  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={shown}
      onChange={(e) => {
        const next = normalizeDecimal(e.target.value);
        if (next !== null) onChange(next);
      }}
    />
  );
}

export default DecimalInput;
