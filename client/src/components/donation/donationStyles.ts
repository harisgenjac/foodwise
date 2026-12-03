import { CARD, CARD_INPUT, CARD_LABEL, FOCUS_RING } from "../form/cardFormStyles.js";

// The donation pages' shapes (design/donations/): the list, its cards and the form. The card, the
// fields and the labels are the shared ones of form/cardFormStyles.

export const DONATION_CARD = CARD;
export { FOCUS_RING };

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

export const DONATION_INPUT = CARD_INPUT;
export const DONATION_LABEL = CARD_LABEL;
