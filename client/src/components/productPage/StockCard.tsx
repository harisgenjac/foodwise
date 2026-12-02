import { useId } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, AlertTriangle } from "lucide-react";
import { formatNumber } from "../../utils/numbers.js";

interface StockCardProps {
  unit: string;
  total: number;
  available: number;
  ordered: number;
  // Only the owner knows what it sold in its own shop (for anyone else it is part of "ordered"):
  // undefined leaves the segment, the tile and the orders line out.
  soldInShop?: number;
  // What the till sold of Pending orders (the owner's shortage those orders must give up).
  shopShortage?: number;
}

const SEGMENTS = [
  { key: "available", color: "bg-brand-800" },
  { key: "ordered", color: "bg-accent-700" },
  { key: "soldInShop", color: "bg-neutral-400" },
] as const;

// "Stanje zaliha" on the store's product page (design/my-product-details/): a bar split into
// available (green), ordered (orange) and sold in the shop (grey), with a tile per part below. The
// bar is one image with a text alternative. The owner also gets "Pogledaj narudžbe" (the Orders page)
// when some of the product is in orders, "Nema narudžbi za ovaj proizvod." otherwise.
function StockCard({ unit, total, available, ordered, soldInShop, shopShortage = 0 }: StockCardProps) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const isOwner = soldInShop !== undefined;
  const amount = (value: number) => `${formatNumber(value, i18n.language, 3, 0)} ${unit}`;
  const values = { available, ordered, soldInShop: soldInShop ?? 0 };
  const parts = SEGMENTS.filter((segment) => isOwner || segment.key !== "soldInShop").map((segment) => ({
    ...segment,
    label: t(`myProducts.stock.${segment.key}`),
    value: values[segment.key],
  }));
  const barLabel = t("myProducts.stock.barLabel", {
    parts: parts.map((part) => `${part.label} ${amount(part.value)}`).join(", "),
    total: amount(total),
  });

  return (
    <section
      aria-labelledby={titleId}
      data-testid="stock-card"
      className="flex flex-col gap-[18px] rounded-[20px] border border-[#EEEDEB] bg-white p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)] sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={titleId} className="text-xl font-extrabold text-neutral-900">
          {t("myProducts.stockTitle")}
        </h2>
        {isOwner &&
          (ordered > 0 ? (
            <Link
              to="/orders"
              className="inline-flex items-center gap-1.5 rounded-sm text-sm font-bold text-brand-800 hover:underline hover:underline-offset-[3px] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
            >
              {t("myProducts.stock.viewOrders")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : (
            <p className="text-[13px] text-neutral-600">{t("myProducts.stock.noOrders")}</p>
          ))}
      </div>

      <div role="img" aria-label={barLabel} data-testid="stock-bar" className="flex h-3.5 gap-[3px] overflow-hidden rounded-full bg-neutral-100">
        {total > 0 &&
          parts
            .filter((part) => part.value > 0)
            .map((part) => (
              <div
                key={part.key}
                data-segment={part.key}
                className={`h-full ${part.color}`}
                style={{ width: `${Math.min((part.value / total) * 100, 100)}%` }}
              />
            ))}
      </div>

      <ul className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
        {parts.map((part) => (
          <li
            key={part.key}
            data-testid={`stock-${part.key}`}
            className="flex flex-col gap-1 rounded-[14px] border border-[#EEEDEB] bg-neutral-50 px-4 py-3.5"
          >
            <span className="flex items-center gap-2 text-[13px] font-semibold text-neutral-600">
              <span className={`h-2.5 w-2.5 rounded-[3px] ${part.color}`} aria-hidden="true" />
              {part.label}
            </span>
            <span className="text-xl font-extrabold text-neutral-900">{amount(part.value)}</span>
          </li>
        ))}
      </ul>

      {shopShortage > 0 && (
        <p className="flex items-start gap-2 text-sm font-medium text-warning-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {t("myProducts.stock.shortage", { amount: amount(shopShortage) })}
        </p>
      )}
    </section>
  );
}

export default StockCard;
