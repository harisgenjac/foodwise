import { formatNumber } from "./numbers.js";

// Food handed over through picked-up (Completed) orders, as the admin and company statistics return it:
// weight and volume normalised to kg and l, kom and pak counted together as pieces.
interface SavedFoodTotals {
  kg: number;
  l: number;
  pieces: number;
}

// One decimal at most; with `language` in its format (a decimal comma in Bosnian).
const formatTotal = (value: number, language?: string) =>
  language ? formatNumber(value, language, 1, 0) : Number.isInteger(value) ? String(value) : value.toFixed(1);

// Returns the non-zero totals as display strings, e.g. ["42.5 kg", "12 l", "30 kom"] (["42,5 kg", …]
// with `language` "bs").
export function formatSavedFood(totals: SavedFoodTotals, piecesLabel: string, language?: string): string[] {
  const parts: string[] = [];
  if (totals.kg > 0) parts.push(`${formatTotal(totals.kg, language)} kg`);
  if (totals.l > 0) parts.push(`${formatTotal(totals.l, language)} l`);
  if (totals.pieces > 0) parts.push(`${formatTotal(totals.pieces, language)} ${piecesLabel}`);
  return parts;
}
