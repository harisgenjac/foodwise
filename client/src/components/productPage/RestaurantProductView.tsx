import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import api from "../../api/axios.js";
import { useFetch } from "../../hooks/useFetch.js";
import { useAddToCart } from "../../hooks/useAddToCart.js";
import ProductHero, { type HeroBlock } from "./ProductHero.js";
import ProductInfoPanels from "./ProductInfoPanels.js";
import MoreFromStore from "./MoreFromStore.js";
import StoreCartBar from "../storePage/StoreCartBar.js";
import { getDaysUntilExpiry } from "../../utils/expiry.js";
import { openState, openStateText, storeUnavailable } from "../../utils/storeHours.js";
import { formatPauseEnd, isPaused } from "../../utils/orderPause.js";
import type { Product, User } from "../../types/index.js";

// The store's offers asked for the row under the product: one more than the row shows, since this
// product is usually one of them.
const MORE_LIMIT = 13;

// The restaurant's product page under the breadcrumbs (design/product-details/): the hero with the
// amount and "Dodaj u korpu", the "Detalji proizvoda" / "O prodavnici" toggles, the store's other
// offers and the store page's cart bar. The store's data (GET /users/stores/:id) gives the open
// state, the pause and the contact; its offers come from the marketplace list (GET /products).
function RestaurantProductView({ product }: { product: Product }) {
  const { t } = useTranslation();
  const [store, setStore] = useState<User | null>(null);
  const cart = useAddToCart({
    onSaved: (saved) => {
      if (saved.id === product.id) toast.success(t("productPage.cartSaved", { name: product.name }));
    },
  });
  const offers = useFetch<Product>("/products", "products", {
    store_id: String(product.store_id),
    sort: "expiry",
    limit: MORE_LIMIT,
  });

  useEffect(() => {
    let current = true;
    api
      .get(`/users/stores/${product.store_id}`)
      .then((response) => {
        if (current) setStore(response.data.store);
      })
      .catch((err) => console.error(err));
    return () => {
      current = false;
    };
  }, [product.store_id]);

  const available = parseFloat(product.available_quantity ?? product.quantity);
  const state = store ? openState(store.opening_schedule) : null;
  const storeOff = store !== null && storeUnavailable(store, state);
  let block: HeroBlock = null;
  if (product.status !== "Available" || available <= 0 || getDaysUntilExpiry(product) < 0) {
    block = { reason: "product" };
  } else if (store && storeOff) {
    block = {
      reason: "store",
      detail: isPaused(store)
        ? t("storePage.paused", { until: formatPauseEnd(store.orders_paused_until ?? null, t) })
        : state
          ? openStateText(state, t)
          : "",
    };
  }

  const others = offers.data.filter((offer) => offer.id !== product.id).slice(0, MORE_LIMIT - 1);
  const total = offers.total ?? offers.data.length;

  return (
    <>
      <ProductHero product={product} distanceKm={store?.distance_km ?? product.distance_km} cart={cart} block={block} />
      <ProductInfoPanels product={product} store={store} offers={total} />
      <MoreFromStore
        storeId={product.store_id}
        storeName={store?.business_name ?? product.business_name ?? ""}
        products={others}
        total={total}
        cart={cart}
        unavailable={storeOff}
      />
      <StoreCartBar />
      {cart.confirmDialog}
    </>
  );
}

export default RestaurantProductView;
