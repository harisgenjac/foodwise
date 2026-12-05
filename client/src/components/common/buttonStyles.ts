// The app's page buttons: fully rounded pills, 48 px high. Primary is the green fill, secondary a
// green outline. Dialogs use their own (common/dialog), the same shapes.

const FOCUS = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";
const PILL = `inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`;

export const BUTTON_PRIMARY = `${PILL} bg-brand-800 text-white shadow-sm shadow-brand-800/20 hover:bg-brand-900`;
export const BUTTON_SECONDARY = `${PILL} border border-brand-800 bg-white text-brand-800 hover:bg-[#F0FDF4]`;
// A soft green fill (a quieter positive action, e.g. "Otvori").
export const BUTTON_SOFT = `${PILL} bg-brand-50 text-brand-800 hover:bg-brand-100`;
// A destructive action: a red outline, never a red fill (as DIALOG_DANGER).
export const BUTTON_DANGER = `${PILL} border border-danger-300 bg-white text-danger-700 hover:border-danger-400 hover:bg-danger-50`;

// The same pills at 44 px for a table row or a phone card (e.g. "Ukloni", "Obradi").
const PILL_SM = `inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`;
export const ROW_BUTTON_PRIMARY = `${PILL_SM} bg-brand-800 text-white hover:bg-brand-900`;
export const ROW_BUTTON_SECONDARY = `${PILL_SM} border border-brand-800 bg-white text-brand-800 hover:bg-[#F0FDF4]`;
export const ROW_BUTTON_SOFT = `${PILL_SM} bg-brand-50 text-brand-800 hover:bg-brand-100`;
export const ROW_BUTTON_DANGER = `${PILL_SM} border border-danger-300 bg-white text-danger-700 hover:border-danger-400 hover:bg-danger-50`;

// A round 44 px icon-only button (a TipButton) in a table row, where a row has more than one action.
export const ICON_BUTTON = `inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-700 transition-colors hover:bg-brand-50 hover:text-brand-800 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`;
export const ICON_BUTTON_DANGER = `inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-danger-300 bg-white text-danger-700 transition-colors hover:border-danger-400 hover:bg-danger-50 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`;

// A status as the redesigned pages' pill (BranchStatusPill, RequestStatusPill): add the colours from
// the status's style map (ORDER_STATUS_STYLES, PRODUCT_STATUS_STYLES …).
export const STATUS_PILL = "inline-flex h-[26px] shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-bold";
