import { useId } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";
import ProductTrack from "../storePage/ProductTrack.js";
import CartOfferCard, { type CartActions } from "../storePage/CartOfferCard.js";
import type { Product } from "../../types/index.js";

interface MoreFromStoreProps {
  storeId: number;
  storeName: string;
  // The store's other offers (this product already left out).
  products: Product[];
  // All the store's offers ("Sve (N)").
  total: number;
  cart: CartActions;
  // The store takes no orders right now: grayscale cards with a disabled "+", as on the store page.
  unavailable: boolean;
}

// "Još iz prodavnice <store>" under the product (design/product-details/): "Sve (N) →" to the store
// page and the store's other offers as the store page's cards ("+" and the stepper), a slider with
// the lime arrows when there are more than four. Nothing when the store has no other offers.
function MoreFromStore({ storeId, storeName, products, total, cart, unavailable }: MoreFromStoreProps) {
  const { t } = useTranslation();
  const titleId = useId();
  if (products.length === 0) return null;

  return (
    <section aria-labelledby={titleId} data-testid="more-from-store" className="mt-2 flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id={titleId} className="min-w-0 flex-1 text-xl font-extrabold break-words">
          {t("productPage.moreFromStore", { store: storeName })}
        </h2>
        <Link
          to={`/stores/${storeId}`}
          aria-label={t("productPage.allOffersLabel", { count: total, store: storeName })}
          data-testid="more-from-store-all"
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-brand-800 px-[18px] text-sm font-bold text-brand-800 transition-colors hover:bg-brand-50 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
        >
          {t("productPage.allOffers", { count: total })}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <ProductTrack
        products={products}
        renderCard={(product) => <CartOfferCard product={product} cart={cart} unavailable={unavailable} />}
      />
    </section>
  );
}

export default MoreFromStore;
