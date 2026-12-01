import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Minus, Plus } from "lucide-react";
import { formatNumber } from "../../utils/numbers.js";
import { quantityStep } from "../../utils/units.js";
import { minimumQuantity } from "../storePage/CartStepper.js";

interface HeroQuantityStepperProps {
  // The product (for the names of the buttons and the field) and its unit code.
  name: string;
  unit: string;
  // The amount chosen; "Dodaj u korpu" sends it.
  value: number;
  // The product's free quantity.
  max: number;
  onChange: (value: number) => void;
}

const round = (value: number) => Math.round(value * 1000) / 1000;

// The amount to put in the cart on the product page's dark hero (design/product-details/):
// "−  3 pak  +" on a darker green pill with lime buttons. Like the store page's CartStepper it steps
// by the unit (quantityStep) and stops at the free quantity, but it only chooses an amount: it never
// goes below the minimum (no bin) and saves nothing until the button next to it is pressed. The
// amount is also a field: a typed amount is kept between the minimum and the free quantity on blur
// or Enter; anything else goes back.
function HeroQuantityStepper({ name, unit, value, max, onChange }: HeroQuantityStepperProps) {
  const { t, i18n } = useTranslation();
  const step = quantityStep(unit);
  const minimum = minimumQuantity(unit, max);
  const shown = formatNumber(value, i18n.language, 3, 0);
  // The text while the field is being edited; null shows the amount.
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const typed = parseFloat(draft.replace(",", "."));
    setDraft(null);
    if (!Number.isFinite(typed)) return;
    const amount = round(Math.min(Math.max(typed, minimum), max));
    if (amount !== value) onChange(amount);
  };

  const button =
    "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-lime transition-colors hover:bg-brand-900 focus-visible:outline-[3px] focus-visible:outline-brand-300 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

  return (
    <div
      role="group"
      aria-label={t("productPage.stepperLabel", { name })}
      data-testid="hero-stepper"
      className="flex h-[52px] min-w-[150px] shrink-0 items-center justify-between gap-1 rounded-full border border-[#2F6B45] bg-brand-800 px-1 sm:min-w-[170px]"
    >
      <button
        type="button"
        disabled={value <= minimum}
        onClick={() => onChange(round(Math.max(value - step, minimum)))}
        aria-label={t("stepper.decrease", { name })}
        className={button}
      >
        <Minus className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
      <span className="flex min-w-0 items-center justify-center gap-1">
        <input
          type="text"
          inputMode="decimal"
          value={draft ?? shown}
          style={{ width: `${Math.max((draft ?? shown).length, 1) + 1}ch` }}
          onChange={(event) => setDraft(event.target.value)}
          onFocus={(event) => event.target.select()}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") setDraft(null);
          }}
          aria-label={t("productPage.quantityField", { name, unit })}
          className="h-10 min-w-[3ch] rounded-lg bg-transparent p-0 text-center font-[inherit] text-[17px] font-extrabold text-white outline-none focus:bg-brand-900 focus:ring-2 focus:ring-brand-300"
        />
        <span className="text-sm font-bold text-lime">{unit}</span>
      </span>
      <button
        type="button"
        disabled={value >= max}
        onClick={() => onChange(round(Math.min(value + step, max)))}
        aria-label={t("stepper.increase", { name })}
        className={button}
      >
        <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
    </div>
  );
}

export default HeroQuantityStepper;
