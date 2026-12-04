// The app's page buttons: fully rounded pills, 48 px high. Primary is the green fill, secondary a
// green outline. Dialogs use their own (common/dialog), the same shapes.

const FOCUS = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";
const PILL = `inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`;

export const BUTTON_PRIMARY = `${PILL} bg-brand-800 text-white shadow-sm shadow-brand-800/20 hover:bg-brand-900`;
export const BUTTON_SECONDARY = `${PILL} border border-brand-800 bg-white text-brand-800 hover:bg-[#F0FDF4]`;
