import { useId } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { LucideIcon } from "lucide-react";
import { CalendarDays, HandHeart, Hourglass, Package, Pencil, Scale, Store, Trash2 } from "lucide-react";
import ProductImage from "../product/ProductImage.js";
import { discountPercent, formatKm } from "../dashboard/OfferCard.js";
import { getCategoryIcon, getCategoryTint } from "../../utils/categoryIcons.js";
import { formatDotDate, getDaysUntilExpiry } from "../../utils/expiry.js";
import { formatNumber } from "../../utils/numbers.js";
import type { Product } from "../../types/index.js";

// The status pill on the dark hero, per product status.
const STATUS_PILL: Record<Product["status"], string> = {
  Available: "bg-brand-100 text-brand-900",
  Sold: "bg-white/15 text-white",
  Expired: "bg-danger-100 text-danger-800",
  Removed: "bg-white/15 text-white",
};

// The hero's own colours with no token: the coral of an expiry two days away or less (as in OrderSteps).
const CORAL_PILL = "bg-[#F2715C] text-neutral-900";

const heroButton =
  "inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-bold whitespace-nowrap transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";
const ghostButton = `${heroButton} border border-white/40 text-white hover:bg-white/10`;

// The owner's actions; each one is shown only when the page passes its handler.
export interface StoreProductActions {
  onDonate?: () => void;
  onSellInShop?: () => void;
  onDelete?: () => void;
}

interface StoreProductHeroProps {
  product: Product;
  // The owner's actions ("Uredi" always, the rest when given); null for another store's product.
  actions: StoreProductActions | null;
}

function InfoTile({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-[14px] bg-white/8 px-3.5 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-white/12 text-lime">
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-xs font-semibold text-brand-200">{label}</span>
        {children}
      </div>
    </div>
  );
}

// The store's product page hero (design/my-product-details/), the dark green card of the restaurant's
// product page: the status, expiry (coral from two days left, lime otherwise) and category pills, the
// name and description, the price per unit with the old one and the discount, four tiles (available,
// total, expiry date in red from two days left, added) and the owner's actions. On the right the
// product image with the discount, or the category's tint and icon without an image.
function StoreProductHero({ product, actions }: StoreProductHeroProps) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const language = i18n.language;
  const original = Number(product.original_price);
  const price = Number(product.discounted_price);
  const discount = discountPercent(original, price);
  const days = getDaysUntilExpiry(product);
  const expiresSoon = days <= 2;
  const amount = (value: number) => `${formatNumber(value, language, 3, 0)} ${product.unit}`;
  const available = parseFloat(product.available_quantity ?? product.quantity);
  const categories = t("categories", { returnObjects: true }) as Record<string, string>;
  const statusLabel = t(`myProducts.status.${product.status}`, { defaultValue: t(`productStatus.${product.status}`) });
  const expiry =
    days <= 0
      ? t("productPage.expiresToday")
      : days === 1
        ? t("productPage.expiresTomorrow")
        : t("productPage.expiresInDays", { count: days });
  const CategoryIcon = getCategoryIcon(product.category);

  return (
    <section
      aria-labelledby={titleId}
      data-testid="store-product-hero"
      className="flex flex-wrap gap-6 rounded-[28px] bg-brand-900 p-4 text-white sm:p-6 md:gap-7"
    >
      <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-[18px] sm:p-2">
        <div className="flex flex-wrap gap-2">
          <span
            data-testid="product-status"
            className={`inline-flex h-[30px] items-center rounded-full px-3 text-[13px] font-extrabold ${STATUS_PILL[product.status]}`}
          >
            {statusLabel}
          </span>
          {product.status === "Available" && days >= 0 && (
            <span
              data-testid="hero-expiry"
              className={`inline-flex h-[30px] items-center gap-1.5 rounded-full px-3 text-[13px] font-extrabold ${
                expiresSoon ? CORAL_PILL : "bg-lime text-brand-900"
              }`}
            >
              <Hourglass className="h-3.5 w-3.5" aria-hidden="true" />
              {expiry}
            </span>
          )}
          <span className="inline-flex h-[30px] items-center rounded-full border border-white/35 px-3 text-[13px] font-bold">
            {categories[product.category] || product.category}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <h1 id={titleId} className="text-[32px] leading-[1.1] font-extrabold tracking-[-0.02em] break-words sm:text-[44px]">
            {product.name}
          </h1>
          {product.business_name && actions === null && (
            <p className="text-[15px] text-brand-200">{[product.business_name, product.city].filter(Boolean).join(" · ")}</p>
          )}
          {product.description && <p className="text-base break-words text-brand-100">{product.description}</p>}
        </div>

        <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span data-testid="hero-price" className="text-[40px] leading-none font-extrabold tracking-[-0.02em] text-lime sm:text-5xl">
            {formatKm(price, language)}
          </span>
          <span className="text-base text-brand-100">/ {product.unit}</span>
          {discount > 0 && (
            <>
              <span className="text-[17px] text-brand-300 line-through">{formatKm(original, language)}</span>
              <span
                data-testid="hero-discount"
                className="inline-flex h-7 items-center self-center rounded-full bg-accent-700 px-2.5 text-[13px] font-extrabold"
              >
                −{discount}%
              </span>
            </>
          )}
        </p>

        <div className="grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-2">
          <InfoTile icon={Scale} label={t("myProducts.availableQuantity")}>
            <span className="font-extrabold">{amount(available)}</span>
          </InfoTile>
          <InfoTile icon={Package} label={t("myProducts.totalQuantity")}>
            <span className="font-extrabold">{amount(parseFloat(product.quantity))}</span>
          </InfoTile>
          <InfoTile icon={Hourglass} label={t("dashboard.expiryDate")}>
            <span data-testid="hero-expiry-date" className={`font-extrabold ${expiresSoon ? "text-danger-300" : ""}`}>
              {formatDotDate(product.expiry_date)}
            </span>
          </InfoTile>
          <InfoTile icon={CalendarDays} label={t("myProducts.createdAt")}>
            <span className="font-extrabold">{formatDotDate(product.created_at)}</span>
          </InfoTile>
        </div>

        {actions && (
          <div className="flex flex-wrap gap-2.5 pt-1">
            <Link
              to={`/edit-product/${product.id}`}
              className={`${heroButton} bg-lime text-brand-900 hover:bg-[#D9F99D]`}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {t("myProducts.editButton")}
            </Link>
            {actions.onDonate && (
              <button type="button" onClick={actions.onDonate} className={ghostButton}>
                <HandHeart className="h-4 w-4" aria-hidden="true" />
                {t("donations.fromProduct.button")}
              </button>
            )}
            {actions.onSellInShop && (
              <button type="button" onClick={actions.onSellInShop} className={ghostButton}>
                <Store className="h-4 w-4" aria-hidden="true" />
                {t("soldInShop.button")}
              </button>
            )}
            {actions.onDelete && (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={actions.onDelete}
                className={`${heroButton} border border-danger-200/45 text-danger-200 hover:bg-danger-200/10`}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {t("myProducts.deleteButton")}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-[2_1_320px] max-md:order-first">
        <div
          className={`relative flex min-h-[220px] flex-1 items-center justify-center overflow-hidden rounded-[20px] sm:min-h-[320px] md:min-h-[420px] ${
            product.image_url ? "bg-brand-100" : getCategoryTint(product.category)
          }`}
        >
          {product.image_url ? (
            <ProductImage imageUrl={product.image_url} alt={product.name} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <CategoryIcon data-testid="hero-category-icon" className="h-24 w-24" strokeWidth={1.5} aria-hidden="true" />
          )}
          {discount > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-4 left-4 flex h-[30px] items-center rounded-full bg-accent-700 px-3 text-[13px] font-extrabold text-white"
            >
              −{discount}%
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

export default StoreProductHero;
