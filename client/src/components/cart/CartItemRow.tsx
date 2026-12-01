import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Info, Trash2 } from "lucide-react";
import ProductImage from "../product/ProductImage.js";
import CartStepper from "../storePage/CartStepper.js";
import { formatKm } from "../dashboard/OfferCard.js";
import { CART_NOTE } from "./CartSection.js";
import { daysFromToday } from "../../utils/expiry.js";
import type { CartLine } from "../../types/index.js";

interface CartItemRowProps {
  line: CartLine;
  busy: boolean;
  // 0 removes the line.
  onSetQuantity: (quantity: number) => void;
  onRemove: () => void;
}

// One product of the cart (design/cart/): the image, the name linked to the product, the price per
// unit with the full price struck through, the expiry (red today and tomorrow), the stepper (the
// unit's steps, up to what is available), the line total and a remove button. A product that is no
// longer available is grey, without the stepper, and can only be removed.
function CartItemRow({ line, busy, onSetQuantity, onRemove }: CartItemRowProps) {
  const { t, i18n } = useTranslation();
  const km = (value: number | string) => formatKm(Number(value), i18n.language);
  const unavailable = line.flags.unavailable;
  const quantity = Number(line.quantity);
  const available = Number(line.available_quantity);
  const days = daysFromToday(line.expiry_date.slice(0, 10));
  const expiry =
    days <= 0 ? t("product.expiresToday") : days === 1 ? t("product.expiresTomorrow") : t("product.expiresInDays", { count: days });
  const total = Math.min(quantity, unavailable ? quantity : available) * Number(line.discounted_price);

  return (
    <li data-testid="cart-line" className="flex flex-col gap-2.5 border-b border-neutral-100 py-4">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
        <ProductImage
          imageUrl={line.image_url}
          alt=""
          className={`h-16 w-16 shrink-0 rounded-[14px] object-cover ${unavailable ? "opacity-60 grayscale" : ""}`}
        />
        <div className="min-w-0 flex-[1_1_180px]">
          <Link
            to={`/products/${line.product_id}`}
            className={`rounded-sm text-base font-bold break-words hover:text-brand-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800 ${
              unavailable ? "text-neutral-500" : "text-neutral-900"
            }`}
          >
            {line.name}
          </Link>
          <p className={`text-[13px] ${unavailable ? "text-neutral-500" : "text-neutral-600"}`}>
            <span className={`font-bold ${unavailable ? "" : "text-accent-700"}`}>{km(line.discounted_price)}</span> /{" "}
            {line.unit}
            {Number(line.original_price) > Number(line.discounted_price) && (
              <>
                {" · "}
                <s>
                  <span className="sr-only">{t("cart.item.fullPrice")} </span>
                  {km(line.original_price)}
                </s>
              </>
            )}
          </p>
          <p
            data-testid="cart-line-expiry"
            className={`text-xs ${!unavailable && days <= 1 ? "font-bold text-danger-700" : "font-medium text-neutral-600"} ${
              unavailable ? "text-neutral-500" : ""
            }`}
          >
            {t("cart.item.expires", { when: expiry })}
          </p>
        </div>
        {/* The stepper, total and remove button stay together and wrap under the name on phones. */}
        <div className="ml-auto flex items-center gap-3.5">
          {!unavailable && (
            <CartStepper
              name={line.name}
              unit={line.unit}
              value={quantity}
              max={available}
              busy={busy}
              onChange={onSetQuantity}
              className="w-[150px]"
            />
          )}
          <span
            data-testid="cart-line-total"
            className={`min-w-[84px] text-right text-base font-extrabold ${unavailable ? "text-neutral-500" : ""}`}
          >
            {km(total)}
          </span>
          <button
            type="button"
            onClick={onRemove}
            disabled={busy}
            aria-label={t("cart.remove", { name: line.name })}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-neutral-500 hover:bg-danger-50 hover:text-danger-700 focus-visible:outline-2 focus-visible:outline-brand-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </div>
      </div>
      {unavailable && (
        <p data-testid="cart-line-unavailable" className={CART_NOTE}>
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {t("cart.item.unavailable")}
        </p>
      )}
    </li>
  );
}

export default CartItemRow;
