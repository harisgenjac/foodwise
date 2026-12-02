// The donation pages' shapes (design/donations/): the list, its cards and the form.

export const DONATION_CARD =
  "rounded-[20px] border border-[#EEEDEB] bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)]";

export const FOCUS_RING = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";

// A one-of or toggle choice (category, serving, the "najkasnije" shortcuts): 44 px, green when chosen.
export const choicePill = (selected: boolean) =>
  `inline-flex h-11 cursor-pointer items-center rounded-full border px-3.5 text-sm font-bold transition-colors ${FOCUS_RING} ${
    selected
      ? "border-brand-800 bg-brand-800 text-white"
      : "border-neutral-200 bg-white text-neutral-900 hover:border-brand-200 hover:bg-brand-50"
  }`;

// An allergen: amber when chosen; 44 px on phones, 38 px from sm as the design.
export const allergenPill = (selected: boolean) =>
  `inline-flex h-11 cursor-pointer items-center rounded-full border px-3.5 text-sm font-bold transition-colors sm:h-[38px] ${FOCUS_RING} ${
    selected
      ? "border-warning-300 bg-warning-100 text-warning-800"
      : "border-neutral-200 bg-white text-neutral-700 hover:border-warning-200 hover:bg-warning-50"
  }`;

// The form's text fields and selects (16 px text on phones, so iOS does not zoom).
export const DONATION_INPUT =
  "h-12 w-full rounded-xl border border-neutral-200 bg-white px-3.5 text-base text-neutral-900 placeholder:text-neutral-400 outline-none transition-colors focus:border-brand-800 focus:ring-[3px] focus:ring-brand-100 sm:text-[15px]";

export const DONATION_LABEL = "mb-1.5 block text-sm font-semibold text-neutral-900";
