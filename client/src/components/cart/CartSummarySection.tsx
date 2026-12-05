import { useTranslation } from "react-i18next";
import { AlertTriangle } from "lucide-react";
import CartSection from "./CartSection.js";
import StorePausedNotice from "../store/StorePausedNotice.js";
import { formatKm } from "../dashboard/OfferCard.js";
import type { Cart } from "../../types/index.js";

interface CartSummarySectionProps {
  cart: Cart;
  // The products that can be sent and what they cost.
  count: number;
  goods: number;
  // The delivery price when delivery is chosen and quoted, else null.
  deliveryPrice: number | null;
  acceptPartial: boolean;
  onAcceptPartial: (value: boolean) => void;
}

// Step 3 of the cart (design/cart/): the products and their total, the delivery price when
// delivery is chosen, the total (with the delivery) and the partial fulfilment checkbox; under them the
// store's pause and the pending orders limit once it is close.
function CartSummarySection({ cart, count, goods, deliveryPrice, acceptPartial, onAcceptPartial }: CartSummarySectionProps) {
  const { t, i18n } = useTranslation();
  const km = (value: number) => formatKm(value, i18n.language);
  // The limit is shown once it is close (from 8 of 10 on).
  const showPending = cart.pending_orders >= cart.max_pending_orders - 2;

  return (
    <CartSection step={3} title={t("cart.steps.summary")} id="cart-summary-title">
      <dl data-testid="cart-summary" className="grid grid-cols-[1fr_auto] gap-2 text-sm">
        <dt className="text-neutral-600">{t("cart.summary.items", { count })}</dt>
        <dd className="font-semibold">{km(goods)}</dd>
        {deliveryPrice !== null && (
          <>
            <dt className="text-neutral-600">{t("orders.totals.delivery", { kind: t("orders.totals.estimate") })}</dt>
            <dd className="font-semibold">{km(deliveryPrice)}</dd>
          </>
        )}
        <dt className="border-t border-neutral-100 pt-2 font-bold text-neutral-900">{t("cart.summary.total")}</dt>
        <dd data-testid="cart-summary-total" className="border-t border-neutral-100 pt-2 font-extrabold text-neutral-900">
          {km(goods + (deliveryPrice ?? 0))}
        </dd>
      </dl>
      <label className="flex cursor-pointer items-start gap-3 text-sm leading-[1.45] text-neutral-700">
        <input
          type="checkbox"
          checked={acceptPartial}
          onChange={(event) => onAcceptPartial(event.target.checked)}
          className="mt-px h-5 w-5 shrink-0 cursor-pointer accent-brand-800"
        />
        <span>
          <strong className="text-neutral-900">{t("cart.partial.title")}</strong>
          <br />
          {t("cart.partial.text")}
        </span>
      </label>
      <StorePausedNotice pause={cart.store} />
      {showPending && (
        <p className="flex gap-2 rounded-xl bg-warning-50 p-3 text-sm text-warning-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {t("cart.checkout.pending", { pending: cart.pending_orders, max: cart.max_pending_orders })}
        </p>
      )}
    </CartSection>
  );
}

export default CartSummarySection;
