import type { InputHTMLAttributes } from "react";
import { useTranslation } from "react-i18next";

type DecimalInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange" | "inputMode"> & {
  // The number as the form keeps it and the server takes it: digits and a point ("9.50"), or "".
  value: string;
  onChange: (value: string) => void;
};

// The value as typed: a comma becomes a point, anything but digits and the first point is dropped.
export const normalizeDecimal = (text: string) => {
  const plain = text.replace(/,/g, ".").replace(/[^\d.]/g, "");
  const point = plain.indexOf(".");
  return point === -1 ? plain : `${plain.slice(0, point + 1)}${plain.slice(point + 1).replace(/\./g, "")}`;
};

// A number field that shows the interface language's decimal separator (bs "9,50", en "9.50") and
// accepts either while typing; the value stays "9.50". A text field with the decimal keyboard, since
// a native number field follows the browser's locale, not the app's.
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
      onChange={(e) => onChange(normalizeDecimal(e.target.value))}
    />
  );
}

export default DecimalInput;
