import type { FocusEvent, ReactNode } from "react";
import { prefersReducedMotion, usePhoneWidth } from "../../hooks/usePhoneWidth.js";

interface PhoneSliderProps {
  // The cards, each a direct child (the grid's items).
  children: ReactNode;
  // The row's name on a phone (a region), e.g. "Nove narudžbe".
  label: string;
  // A card's width on a phone, e.g. "auto-cols-[200px]".
  itemWidthClassName: string;
  // The grid from sm up, every class with its own variant, e.g. "sm:grid-cols-2 xl:grid-cols-4".
  gridClassName: string;
  testId?: string;
}

// A list of cards that is a grid from sm up (as before) and one horizontal row on a phone: native
// swipe with scroll snap card by card, trackpad and shift+wheel, no visible scrollbar and no arrows
// (the next card peeking in shows that it moves). The row bleeds to the screen edges (-mx-4/px-4
// cancel the page gutter, scroll-px-4 lines the first card up with the content) and leaves room for
// the cards' shadows and focus rings (py-2). On a phone it is a focusable region named `label` (the
// arrow keys scroll it), focus inside scrolls a card into view, and scrolling jumps instead of
// gliding with reduced motion.
function PhoneSlider({ children, label, itemWidthClassName, gridClassName, testId }: PhoneSliderProps) {
  const phone = usePhoneWidth();

  const onFocusCapture = (event: FocusEvent<HTMLDivElement>) => {
    if (!phone || !(event.target instanceof HTMLElement) || event.target === event.currentTarget) return;
    const card = [...event.currentTarget.children].find((child) => child.contains(event.target as Node));
    card?.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };

  return (
    <div
      data-testid={testId}
      {...(phone ? { role: "region", "aria-label": label, tabIndex: 0 } : {})}
      onFocusCapture={onFocusCapture}
      className={`-mx-4 -my-2 grid grid-flow-col gap-3 overflow-x-auto scroll-px-4 px-4 py-2 snap-x snap-mandatory [scrollbar-width:none] motion-safe:scroll-smooth focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-800 *:snap-start [&::-webkit-scrollbar]:hidden ${itemWidthClassName} sm:mx-0 sm:my-0 sm:auto-cols-auto sm:grid-flow-row sm:gap-[18px] sm:overflow-visible sm:p-0 ${gridClassName}`}
    >
      {children}
    </div>
  );
}

export default PhoneSlider;
