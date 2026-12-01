import type { ReactNode } from "react";

interface TimeSlotsProps {
  id: string;
  // "Vrijeme preuzimanja danas" and its detail ("· prodavnica 15:00–20:00").
  label: string;
  detail?: string;
  slots: string[];
  selected: string | null;
  onSelect: (slot: string) => void;
  // Shown instead of the slots when none is left.
  empty?: ReactNode;
}

// The cart's time slots (design/cart/): a labelled group of buttons, the chosen one filled green
// (aria-pressed). They wrap on narrow screens.
function TimeSlots({ id, label, detail, slots, selected, onSelect, empty }: TimeSlotsProps) {
  return (
    <div>
      <p id={id} className="mb-2 text-sm font-semibold">
        {label}
        {detail && <span className="font-medium text-neutral-600"> {detail}</span>}
      </p>
      {slots.length === 0 ? (
        empty
      ) : (
        <div role="group" aria-labelledby={id} className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-1.5">
          {slots.map((slot) => {
            const active = slot === selected;
            return (
              <button
                key={slot}
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(slot)}
                className={`h-11 cursor-pointer rounded-xl border text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800 ${
                  active
                    ? "border-brand-800 bg-brand-800 text-white"
                    : "border-neutral-200 bg-white text-neutral-900 hover:border-brand-300 hover:bg-brand-50"
                }`}
              >
                {slot}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default TimeSlots;
