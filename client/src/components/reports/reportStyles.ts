// The Reports page's shapes (design/reports/), shared by its lists and the request dialog.

export const REPORT_CARD =
  "rounded-[20px] border border-[#EEEDEB] bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)]";

const FOCUS = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";

const BUTTON = `inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full px-[18px] text-sm font-bold transition-colors ${FOCUS}`;

// "Zatraži", "Ponovi": white with a green border.
export const OUTLINE_BUTTON = `${BUTTON} cursor-pointer border border-brand-800 bg-white text-brand-800 hover:bg-brand-50`;
// "Preuzmi" of a ready report and the dialog's "Zatraži izvještaj".
export const PRIMARY_BUTTON = `${BUTTON} cursor-pointer bg-brand-800 text-white hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-60`;
// "Preuzmi" while the report is not ready or has expired (a real disabled button).
export const DISABLED_BUTTON = `${BUTTON} cursor-not-allowed border border-neutral-200 bg-neutral-50 text-neutral-400`;
// The dialog's "Odustani" and close button.
export const GHOST_BUTTON = `${BUTTON} cursor-pointer border border-neutral-200 bg-white text-neutral-700 hover:bg-brand-50`;

// The column headers of both lists.
export const HEADER_ROW = "text-xs font-bold text-neutral-600";
