import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Store } from "lucide-react";
import api from "../../api/axios.js";
import { formatDateTime } from "../../utils/admin.js";
import type { ShopSale } from "../../types/index.js";

interface ShopSalesCardProps {
  productId: number;
  unit: string;
  // Changes after a new entry, so the list loads again.
  reloadKey: number;
}

// The store's "Sold in shop" entries for one of its products, newest first (only the store sees
// them; restaurants see just the lower available quantity). Hidden while there are none.
function ShopSalesCard({ productId, unit, reloadKey }: ShopSalesCardProps) {
  const { t } = useTranslation();
  const [sales, setSales] = useState<ShopSale[]>([]);

  useEffect(() => {
    let cancelled = false;
    api
      .get(`/products/${productId}/shop-sales`)
      .then((response) => {
        if (!cancelled) setSales(response.data.sales);
      })
      .catch((err) => console.error("Error loading shop sales:", err));
    return () => {
      cancelled = true;
    };
  }, [productId, reloadKey]);

  if (sales.length === 0) return null;
  const total = sales.reduce((sum, sale) => sum + parseFloat(sale.quantity), 0);

  return (
    <section className="rounded-[20px] border border-[#EEEDEB] bg-white p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)] sm:p-7">
      <h2 className="mb-1 flex items-center gap-2 text-xl font-extrabold text-neutral-900">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-800">
          <Store className="h-4 w-4" strokeWidth={2} />
        </span>
        {t("soldInShop.historyTitle")}
      </h2>
      <p className="mb-4 text-sm text-neutral-500">
        {t("soldInShop.historyTotal", { amount: Math.round(total * 1000) / 1000, unit })}
      </p>
      <ul className="divide-y divide-neutral-100">
        {sales.map((sale) => (
          <li key={sale.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <span className="font-medium text-neutral-900">
              {parseFloat(sale.quantity)} {unit}
            </span>
            <span className="text-neutral-500">{formatDateTime(sale.created_at)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default ShopSalesCard;
