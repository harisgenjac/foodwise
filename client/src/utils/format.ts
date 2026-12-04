import i18n from "../i18n/config.js";
import { formatNumber } from "./numbers.js";

// The one set of display formatters (prices, quantities, dates and times). Every place that shows
// one of these uses them, so the app reads the same everywhere: dates "04.12.2026.", 24-hour
// times "14:30", prices "9,50 KM" and quantities "0,5 kg" (the decimal comma in Bosnian, a dot in
// English). Display only: typed values are parsed elsewhere.

const language = () => i18n.language || "bs";
const pad = (value: number) => String(value).padStart(2, "0");

// "9,50" (bs) / "9.50" (en): an amount of money without the currency, for texts that add "KM".
export const formatPriceNumber = (amount: number | string, lang = language()) =>
  formatNumber(Number(amount), lang, 2);

// "9,50 KM" (bs) / "9.50 KM" (en).
export const formatPrice = (amount: number | string, lang = language()) => `${formatPriceNumber(amount, lang)} KM`;

// "0,5 kg", "15 kom": a quantity without trailing zeros (at most three decimals) and its unit.
export const formatQuantity = (quantity: number | string, unit?: string, lang = language()) => {
  const value = formatNumber(parseFloat(String(quantity)), lang, 3, 0);
  return unit ? `${value} ${unit}` : value;
};

// A timestamp or a Date in local time; null for an invalid one.
const toDate = (value: string | Date) => {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// "04.12.2026." from YYYY-MM-DD (taken as is, no time zone shift), a timestamp or a Date.
export const formatDate = (value: string | Date) => {
  if (typeof value === "string") {
    const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (plain) return `${plain[3]}.${plain[2]}.${plain[1]}.`;
  }
  const date = toDate(value);
  return date ? `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}.` : "";
};

// "14:30" (24-hour clock).
export const formatTime = (value: string | Date) => {
  const date = toDate(value);
  return date ? `${pad(date.getHours())}:${pad(date.getMinutes())}` : "";
};

// "04.12.2026. 14:30".
export const formatDateTime = (value: string | Date) => {
  const date = toDate(value);
  return date ? `${formatDate(date)} ${formatTime(date)}` : "";
};
