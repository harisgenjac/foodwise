// A number in the interface language: bs "1.246,50", en "1,246.50", with `maxDigits` decimals at
// most and `minDigits` at least (by default exactly `maxDigits`). Bosnian swaps the English
// separators instead of asking Intl for "bs-BA": browsers built with a reduced ICU (Playwright's
// Chromium, some WebViews) know the locale but format it like English.
export const formatNumber = (value: number, language: string, maxDigits: number, minDigits = maxDigits) => {
  const english = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: minDigits,
    maximumFractionDigits: maxDigits,
  }).format(value);
  return language === "en" ? english : english.replace(/[.,]/g, (separator) => (separator === "." ? "," : "."));
};

// A decimal number field as typed, in the form the form keeps and the API takes: a comma or a point
// as the decimal sign ("0,5" and "0.5" both become "0.5"), spaces dropped, a leading separator becomes
// "0." ("," → "0."). null rejects the text, so the field keeps what it had: a second separator
// ("1.234,5", thousands separators are not taken), a minus or any other character.
export const normalizeDecimal = (text: string): string | null => {
  const plain = text.replace(/\s/g, "").replace(/,/g, ".");
  if (!/^\d*\.?\d*$/.test(plain)) return null;
  return plain.startsWith(".") ? `0${plain}` : plain;
};

// A typed decimal as a number: "0,5" and "0.5" are 0.5. null when it is empty, not a number in the
// form normalizeDecimal takes (negative, "1.234,5", letters) or has more than `maxDecimals` decimals.
export const parseDecimal = (text: string, maxDecimals?: number): number | null => {
  const normalized = normalizeDecimal(text.trim());
  if (normalized === null || !/\d/.test(text)) return null;
  const decimals = normalized.split(".")[1] ?? "";
  if (maxDecimals !== undefined && decimals.length > maxDecimals) return null;
  return Number(normalized);
};

// The units of the home heroes' stats.
export type StatUnit = "kg" | "KM";

// A home hero stat as a phone shows it (below sm), so it fits a third of a 360 px screen: from 1.000
// up without decimals ("1.000,40 KM" → "1.000 KM"), and a weight from 10.000 kg up in tonnes with one
// decimal ("12.480 kg" → "12,5 t"); below 1.000 with the usual `decimals`. Display only: the desktop
// keeps the full value. The thresholds apply to the value as shown, so 999,996 KM is "1.000 KM".
export const formatCompactStat = (value: number, unit: StatUnit, language: string, decimals: number) => {
  if (unit === "kg" && Math.round(value) >= 10000) {
    return { value: formatNumber(value / 1000, language, 1), unit: "t" };
  }
  if (Number(value.toFixed(decimals)) >= 1000) return { value: formatNumber(value, language, 0), unit };
  return { value: formatNumber(value, language, decimals), unit };
};
