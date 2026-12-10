import { useCallback, useEffect, useId, useRef, useState, type FocusEvent, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { prefersReducedMotion, usePhoneWidth } from "../../hooks/usePhoneWidth.js";

// The next arrow shows only when the row can move more than this many px forward.
const EDGE_TOLERANCE = 4;

interface PhoneSliderProps {
  // The cards, each a direct child (the grid's items).
  children: ReactNode;
  // The row's name on a phone (a region), e.g. "Nove narudžbe".
  label: string;
  // A card's width on a phone, e.g. "auto-cols-[200px]".
  itemWidthClassName: string;
  // The grid from sm up, every class with its own variant, e.g. "sm:grid-cols-2 xl:grid-cols-4".
  gridClassName: string;
  // A round "next" arrow on the right (the store slider's lime arrow) with this name; none without.
  nextLabel?: string;
  // Its vertical position, e.g. "top-[52px]" for the middle of the cards' images.
  arrowPositionClassName?: string;
  testId?: string;
}

// A list of cards that is a grid from sm up (as before) and one horizontal row on a phone: native
// swipe with scroll snap card by card, trackpad and shift+wheel, no visible scrollbar. The row bleeds
// to the screen edges (-mx-4/px-4 cancel the page gutter, scroll-px-4 lines the first card up with the
// content) and leaves room for the cards' shadows and focus rings (py-2). On a phone it is a focusable
// region named `label` (the arrow keys scroll it), focus inside scrolls a card into view, and scrolling
// jumps instead of gliding with reduced motion.
function PhoneSlider({
  children,
  label,
  itemWidthClassName,
  gridClassName,
  nextLabel,
  arrowPositionClassName = "top-1/2 -translate-y-1/2",
  testId,
}: PhoneSliderProps) {
  const phone = usePhoneWidth();
  const trackId = useId();
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollForward, setCanScrollForward] = useState(false);

  const updateArrow = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    setCanScrollForward(track.scrollLeft + track.clientWidth < track.scrollWidth - EDGE_TOLERANCE);
  }, []);

  useEffect(() => {
    if (!nextLabel) return;
    updateArrow();
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateArrow);
    observer.observe(track);
    return () => observer.disconnect();
  }, [children, nextLabel, updateArrow]);

  // One card forward: its width plus the gap.
  const next = () => {
    const track = trackRef.current;
    const card = track?.firstElementChild;
    if (!track || !card) return;
    const step = card.getBoundingClientRect().width + (parseFloat(getComputedStyle(track).columnGap) || 0);
    track.scrollBy({ left: step, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };

  const onFocusCapture = (event: FocusEvent<HTMLDivElement>) => {
    if (!phone || !(event.target instanceof HTMLElement) || event.target === event.currentTarget) return;
    const card = [...event.currentTarget.children].find((child) => child.contains(event.target as Node));
    card?.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };

  return (
    <div className="relative">
      <div
        ref={trackRef}
        id={trackId}
        data-testid={testId}
        {...(phone ? { role: "region", "aria-label": label, tabIndex: 0 } : {})}
        onScroll={nextLabel ? updateArrow : undefined}
        onFocusCapture={onFocusCapture}
        className={`-mx-4 -my-2 grid grid-flow-col gap-3 overflow-x-auto scroll-px-4 px-4 py-2 snap-x snap-mandatory [scrollbar-width:none] motion-safe:scroll-smooth focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-800 *:snap-start [&::-webkit-scrollbar]:hidden ${itemWidthClassName} sm:mx-0 sm:my-0 sm:auto-cols-auto sm:grid-flow-row sm:gap-[18px] sm:overflow-visible sm:p-0 ${gridClassName}`}
      >
        {children}
      </div>
      {nextLabel && (
        <button
          type="button"
          aria-label={nextLabel}
          aria-controls={trackId}
          hidden={!canScrollForward}
          onClick={next}
          className={`absolute right-0 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-lime text-brand-900 shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800 sm:hidden ${arrowPositionClassName}`}
        >
          <ChevronRight className="h-5 w-5" strokeWidth={2.6} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export default PhoneSlider;
