import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Info, Trash2 } from "lucide-react";
import CartSection from "./CartSection.js";
import CartItemRow from "./CartItemRow.js";
import StoreAvatar from "../store/StoreAvatar.js";
import { storeTone } from "../../utils/storeTone.js";
import { formatNumber } from "../../utils/numbers.js";
import type { Cart } from "../../types/index.js";

interface CartItemsSectionProps {
  cart: Cart;
  busy: boolean;
  onSetQuantity: (productId: number, quantity: number) => void;
  onRemove: (productId: number) => void;
  onRemoveUnavailable: () => void;
  onEmpty: () => void;
}

const ghostButton =
  "inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3.5 text-[13px] font-bold text-neutral-600 hover:border-brand-200 hover:bg-brand-50 hover:text-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800 disabled:cursor-not-allowed disabled:opacity-60";

// Step 2 of the cart (design/cart/): the store (logo or initials, the name linked to its page, the
// address and distance), "Isprazni korpu", the products and the note that nothing is reserved.
function CartItemsSection({ cart, busy, onSetQuantity, onRemove, onRemoveUnavailable, onEmpty }: CartItemsSectionProps) {
  const { t, i18n } = useTranslation();
  const store = cart.store;
  const unavailableCount = cart.items.filter((line) => line.flags.unavailable).length;
  const place = [
    [store?.address, store?.city].filter(Boolean).join(", "),
    store?.distance_km != null ? t("cart.store.distance", { km: formatNumber(store.distance_km, i18n.language, 1, 0) }) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const tone = storeTone(store?.id ?? 0);

  return (
    <CartSection step={2} title={t("cart.steps.items")} id="cart-items-title">
      {store && (
        <div className="flex flex-wrap items-center gap-3">
          <StoreAvatar
            store={{ business_name: store.business_name ?? "", logo_url: store.logo_url ?? undefined }}
            decorative
            frameClassName="font-extrabold"
            style={{ backgroundColor: tone.soft, color: tone.strong }}
            className="h-11 w-11 rounded-[14px] text-[15px]"
          />
          <div className="min-w-0 flex-[1_1_200px]">
            <Link
              to={`/stores/${store.id}`}
              className="rounded-sm text-base font-extrabold text-brand-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800"
            >
              {store.business_name}
            </Link>
            {place && <p className="text-[13px] text-neutral-600">{place}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {unavailableCount > 0 && (
              <button type="button" onClick={onRemoveUnavailable} disabled={busy} className={ghostButton}>
                {t("cart.removeUnavailable")}
              </button>
            )}
            <button type="button" onClick={onEmpty} disabled={busy} className={ghostButton}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {t("cart.emptyCart")}
            </button>
          </div>
        </div>
      )}

      <ul aria-label={t("cart.linesLabel")}>
        {cart.items.map((line) => (
          <CartItemRow
            key={line.product_id}
            line={line}
            busy={busy}
            onSetQuantity={(quantity) => onSetQuantity(line.product_id, quantity)}
            onRemove={() => onRemove(line.product_id)}
          />
        ))}
      </ul>

      <p className="flex items-center gap-2 text-[13px] text-neutral-600">
        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t("cart.notHeld")}
      </p>
    </CartSection>
  );
}

export default CartItemsSection;
