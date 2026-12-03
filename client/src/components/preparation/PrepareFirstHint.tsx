import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { Order } from "../../types/index.js";

interface PrepareFirstHintProps {
  order: Pick<Order, "id" | "code" | "in_preparation">;
  // Names the hint for the disabled button's aria-describedby.
  id: string;
  className?: string;
}

// Under a disabled "Označi kao preuzeto" (the order page, Orders, Predaja): a pickup is handed over
// only once the store marked it ready in Priprema. The link opens the order there while it is in
// today's Priprema (a later day's pickup is prepared on its day).
function PrepareFirstHint({ order, id, className = "" }: PrepareFirstHintProps) {
  const { t } = useTranslation();
  return (
    <p id={id} data-testid="prepare-first" className={`text-[13px] text-neutral-700 ${className}`}>
      {t("packing.prepareFirst")}
      {order.in_preparation && (
        <>
          {" "}
          <Link
            to={`/packing?order=${order.code}`}
            onClick={(event) => event.stopPropagation()}
            className="relative z-[2] rounded-sm font-bold whitespace-nowrap text-brand-800 underline underline-offset-2 hover:text-brand-900 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
          >
            {t("packing.openInPreparation")}
          </Link>
        </>
      )}
    </p>
  );
}

export default PrepareFirstHint;
