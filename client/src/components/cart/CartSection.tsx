import type { ReactNode } from "react";

// The redesigned pages' white card (design/cart/): rounded, a light border and a soft double shadow.
export const CART_CARD =
  "rounded-[20px] border border-[#EEEDEB] bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)]";

// A short note in the cart's cards (no pickup time left, an unavailable product): grey, bold, with
// an icon.
export const CART_NOTE = "flex items-start gap-2 rounded-xl bg-neutral-100 px-3 py-2 text-[13px] font-bold text-neutral-700";

interface CartSectionProps {
  step: number;
  title: string;
  // The heading's id, so the section is named by it.
  id: string;
  children: ReactNode;
}

// One numbered step of the cart page: the number on a green circle and the heading, then the content.
function CartSection({ step, title, id, children }: CartSectionProps) {
  return (
    <section aria-labelledby={id} className={`${CART_CARD} flex flex-col gap-4 px-4 py-[22px] sm:px-6`}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-800 text-[15px] font-extrabold text-white"
        >
          {step}
        </span>
        <h2 id={id} className="text-[19px] font-extrabold">
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}

export default CartSection;
