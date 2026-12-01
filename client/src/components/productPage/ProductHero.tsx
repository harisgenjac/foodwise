import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CalendarDays, Info, ShoppingCart } from "lucide-react";
import ProductImage from "../product/ProductImage.js";
import HeroQuantityStepper from "./HeroQuantityStepper.js";
import { minimumQuantity } from "../storePage/CartStepper.js";
import type { CartActions } from "../storePage/CartOfferCard.js";
import { discountPercent, formatKm } from "../dashboard/OfferCard.js";
import { formatNumber } from "../../utils/numbers.js";
import { formatKmDistance } from "../../utils/radius.js";
import { getDaysUntilExpiry } from "../../utils/expiry.js";
import type { Product } from "../../types/index.js";

// Why the product cannot be ordered right now (null: it can): the product itself (sold out,
// expired, removed) or its store (paused or closed; `detail` says until when).
export type HeroBlock = { reason: "product" } | { reason: "store"; detail: string } | null;

interface ProductHeroProps {
  product: Product;
  // From the store's own data when it has loaded (the product's otherwise).
  distanceKm: number | null | undefined;
  cart: CartActions;
  block: HeroBlock;
}

// The restaurant's product page hero (design/product-details/product-details.html), the dark green
// card of the order page: the expiry and category pills, the name, the store (a link) with the
// distance, the description, the price per unit with the old one and the discount; the amount
// (HeroQuantityStepper) and "Dodaj u korpu · <total>" side by side, which puts that amount in the
// cart at once ("Ažuriraj korpu" when the product is already in it: the cart then gets this amount).
// On the right the product image with the discount. A product that cannot be ordered keeps its
// price, gets a note instead of the controls and a grayscale image.
function ProductHero({ product, distanceKm, cart, block }: ProductHeroProps) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const language = i18n.language;
  const original = Number(product.original_price);
  const price = Number(product.discounted_price);
  const discount = discountPercent(original, price);
  const max = parseFloat(product.available_quantity ?? product.quantity);
  const minimum = minimumQuantity(product.unit, max);
  const inCart = cart.quantityOf(product.id);
  const busy = cart.busyId === product.id;
  // The amount the restaurant chose; until it touches the stepper, what the cart holds (kept within
  // the free quantity) or the minimum. The cart may load after the page.
  const [chosen, setChosen] = useState<number | null>(null);
  const quantity = chosen ?? (inCart > 0 ? Math.min(Math.max(inCart, minimum), max) : minimum);
  const total = formatKm(Math.round(price * quantity * 100) / 100, language);
  const days = getDaysUntilExpiry(product);
  const expiry =
    days <= 0
      ? t("productPage.expiresToday")
      : days === 1
        ? t("productPage.expiresTomorrow")
        : t("productPage.expiresInDays", { count: days });
  const statuses = t("productStatus", { returnObjects: true }) as Record<string, string>;
  const categories = t("categories", { returnObjects: true }) as Record<string, string>;
  const amount = (value: number) => `${formatNumber(value, language, 3, 0)} ${product.unit}`;

  const add = () => {
    cart.setQuantity(product, quantity);
    // The cart's amount from now on (also when "Isprazniti korpu?" is cancelled, the field shows the cart again).
    setChosen(null);
  };

  return (
    <section
      aria-labelledby={titleId}
      data-testid="product-hero"
      className="flex flex-wrap gap-6 rounded-3xl bg-brand-900 p-4 text-white sm:p-6 md:gap-7"
    >
      <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-4 sm:px-2 sm:py-3">
        <div className="flex flex-wrap gap-2">
          {product.status === "Available" && days >= 0 ? (
            <span
              data-testid="hero-expiry"
              className="inline-flex h-[30px] items-center gap-1.5 rounded-full bg-lime px-3 text-[13px] font-extrabold text-brand-900"
            >
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              {expiry}
            </span>
          ) : (
            <span
              data-testid="hero-status"
              className="inline-flex h-[30px] items-center rounded-full bg-white/10 px-3 text-[13px] font-extrabold text-white"
            >
              {statuses[product.status] || product.status}
            </span>
          )}
          <span className="inline-flex h-[30px] items-center rounded-full border border-[#4D8A62] px-3 text-[13px] font-bold text-brand-100">
            {categories[product.category] || product.category}
          </span>
        </div>

        <div>
          <h1 id={titleId} className="text-[32px] leading-tight font-extrabold tracking-[-0.02em] break-words sm:text-[42px]">
            {product.name}
          </h1>
          {product.business_name && (
            <p className="mt-1.5 text-[15px]">
              <Link
                to={`/stores/${product.store_id}`}
                data-testid="hero-store"
                className="rounded-sm font-bold text-lime underline-offset-[3px] hover:underline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
              >
                {product.business_name}
              </Link>
              {distanceKm !== null && distanceKm !== undefined && (
                <span className="text-brand-200"> · {formatKmDistance(distanceKm, language)}</span>
              )}
            </p>
          )}
          {product.description && <p className="mt-2 text-[15px] break-words text-brand-100">{product.description}</p>}
        </div>

        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span data-testid="hero-price" className="text-[40px] leading-none font-extrabold tracking-[-0.02em] text-lime sm:text-5xl">
            {formatKm(price, language)}
          </span>
          <span className="text-base text-brand-200">/ {product.unit}</span>
          {discount > 0 && (
            <>
              <span className="text-lg text-[#9CC7AD] line-through">{formatKm(original, language)}</span>
              <span
                data-testid="hero-discount"
                className="inline-flex h-7 items-center self-center rounded-full bg-accent-700 px-2.5 text-[13px] font-extrabold"
              >
                −{discount}%
              </span>
            </>
          )}
        </p>

        {block === null ? (
          <div className="mt-auto flex flex-col gap-3">
            <div className="flex flex-col gap-3 min-[400px]:flex-row">
              <HeroQuantityStepper name={product.name} unit={product.unit} value={quantity} max={max} onChange={setChosen} />
              <button
                type="button"
                onClick={add}
                disabled={busy}
                data-testid="hero-add"
                className="inline-flex min-h-[52px] min-w-0 flex-1 cursor-pointer items-center justify-center gap-2.5 rounded-full bg-lime px-5 py-2 text-center text-[15px] font-extrabold text-brand-900 transition-colors hover:bg-[#D9F99D] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300 disabled:cursor-wait disabled:opacity-70 sm:px-6 sm:text-base"
              >
                <ShoppingCart className="h-5 w-5 shrink-0" aria-hidden="true" />
                {t(inCart > 0 ? "productPage.updateCart" : "productPage.addToCart", { total })}
              </button>
            </div>
            <p className="text-[13px] text-brand-200">{t("productPage.maxNote", { amount: amount(max) })}</p>
          </div>
        ) : (
          <div
            data-testid="hero-unavailable"
            className="mt-auto flex items-start gap-3 rounded-2xl border border-[#2F6B45] bg-brand-800 px-4 py-3.5"
          >
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-lime" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-bold">
                {block.reason === "product" ? t("productPage.productUnavailable") : t("productPage.storeUnavailable")}
              </p>
              {block.reason === "store" && block.detail && <p className="mt-0.5 text-sm text-brand-200">{block.detail}</p>}
            </div>
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-[1_1_360px] max-md:order-first">
        <div
          className={`relative min-h-[220px] flex-1 overflow-hidden rounded-[18px] bg-brand-100 sm:min-h-[320px] ${block ? "grayscale" : ""}`}
          data-unavailable={block ? true : undefined}
        >
          <ProductImage imageUrl={product.image_url} alt={product.name} className="absolute inset-0 h-full w-full object-cover" />
          {discount > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-4 left-4 flex h-[30px] items-center rounded-full bg-accent-700 px-3 text-sm font-extrabold"
            >
              −{discount}%
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

export default ProductHero;
