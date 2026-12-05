import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, CheckCircle2, Info } from "lucide-react";
import SendChangesList from "../order/SendChangesList.js";
import { CART_CARD } from "./CartSection.js";
import { formatKm } from "../dashboard/OfferCard.js";
import { deliveryTotals, deliveryTotalsText, formatOrderCode } from "../../utils/orders.js";
import { formatClock } from "../../utils/delivery.js";
import type { DeliveryMode, FulfilmentMethod, SendChange } from "../../types/index.js";

// What POST /orders answered: the order (with its items) and what sending changed.
export interface SentOrder {
  order: {
    id: number;
    code: string;
    fulfilment_method: FulfilmentMethod;
    pickup_at: string;
    delivery_mode: DeliveryMode | null;
    delivery_fee_estimate: string | null;
    delivery_estimated_at: string | null;
    items: { quantity: string; unit_price: string }[];
  };
  changes: SendChange[];
  storeName: string;
}

interface CartSentViewProps {
  sent: SentOrder;
  // Products that were not sent stayed in the cart.
  leftInCart: boolean;
  onBack: () => void;
}

// Shown in place of the cart after sending: the order's code, total and store, the pickup or
// delivery time, every change sending made, and the way on (the order, back to the cart or the offers).
function CartSentView({ sent, leftInCart, onBack }: CartSentViewProps) {
  const { t, i18n } = useTranslation();
  const km = (value: number | string) => formatKm(Number(value), i18n.language);
  const { order } = sent;
  const goods = order.items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unit_price), 0);
  // A delivery: the products, the estimated delivery and the two together, as everywhere else.
  const totals = deliveryTotals({ ...order, status: "Pending", delivery: null, total: String(goods) });
  const total = totals ? totals.total : goods;
  const when =
    order.fulfilment_method === "DELIVERY"
      ? t(order.delivery_mode === "SCHEDULED" ? "cart.sent.deliveryScheduled" : "cart.sent.delivery", {
          time: formatClock(order.delivery_estimated_at ?? ""),
          fee: km(order.delivery_fee_estimate ?? 0),
        })
      : t("cart.sent.pickup", { time: formatClock(order.pickup_at) });
  const secondary =
    "inline-flex h-12 flex-1 cursor-pointer items-center justify-center rounded-full border border-brand-800 bg-white px-5 text-[15px] font-bold text-brand-800 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800";

  return (
    <section aria-labelledby="sent-title" className={`${CART_CARD} flex flex-col gap-4 px-4 py-6 sm:px-6`}>
      <h1 id="sent-title" className="flex items-center gap-3 text-[22px] font-extrabold tracking-[-0.01em]">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-800">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </span>
        {t("orders.send.sentTitle", { code: formatOrderCode(order.code) })}
      </h1>
      <p className="text-[15px] text-neutral-700">{t("orders.send.sentText", { total: km(total), store: sent.storeName })}</p>
      {totals && (
        <p data-testid="sent-totals" className="text-[15px] text-neutral-700">
          {deliveryTotalsText(totals, t, i18n.language)}
        </p>
      )}
      <p className="text-[15px] font-semibold text-neutral-900">{when}</p>
      <SendChangesList changes={sent.changes} />
      {leftInCart && (
        <p className="flex gap-2 text-sm text-neutral-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {t("cart.sent.leftInCart")}
        </p>
      )}
      <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
        {leftInCart ? (
          <button type="button" onClick={onBack} className={secondary}>
            {t("cart.sent.backToCart")}
          </button>
        ) : (
          <Link to="/search" className={secondary}>
            {t("cart.sent.toOffers")}
          </Link>
        )}
        <Link
          to={`/orders/${order.id}`}
          className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-brand-800 px-5 text-[15px] font-bold text-white hover:bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800"
        >
          {t("cart.sent.viewOrder")}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

export default CartSentView;
