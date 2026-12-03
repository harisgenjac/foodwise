// The redesigned forms' shapes (design/donations/, design/add-product/): the white card, the 48 px
// fields, the bold labels and the orange asterisk. The donation pages use them as donationStyles.

export const CARD =
  "rounded-[20px] border border-[#EEEDEB] bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)]";

export const FOCUS_RING = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";

// Text fields and selects (16 px text on phones, so iOS does not zoom).
export const CARD_INPUT =
  "h-12 w-full rounded-xl border border-neutral-200 bg-white px-3.5 text-base text-neutral-900 placeholder:text-neutral-400 outline-none transition-colors focus:border-brand-800 focus:ring-[3px] focus:ring-brand-100 sm:text-[15px]";

export const CARD_LABEL = "mb-1.5 block text-sm font-semibold text-neutral-900";

// The red border and ring of a field with an error.
export const CARD_INVALID = "border-danger-400 focus:border-danger-400 focus:ring-danger-100";

// The asterisk of a required field (accent-700, #C2410C). CSS content, so not part of the label's
// accessible name; the field itself carries aria-required.
export const cardRequiredMark = "after:ml-0.5 after:text-accent-700 after:content-['*']";
