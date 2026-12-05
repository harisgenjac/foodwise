import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";
import ActionsMenu, { type ActionsMenuItem } from "../common/ActionsMenu.js";
import ProductImage from "../product/ProductImage.js";
import { discountPercent, formatKm } from "../dashboard/OfferCard.js";
import { getCategoryIcon, getCategoryTint } from "../../utils/categoryIcons.js";
import { formatDotDate, getDaysUntilExpiry } from "../../utils/expiry.js";
import { formatNumber } from "../../utils/numbers.js";
import { PRODUCT_STATUS_STYLES } from "../../utils/productStatus.js";
import type { Product } from "../../types/index.js";

type MyProductCardProps =
  | {
      product: Product;
      preview?: false;
      // The "⋯" menu's items (the page decides which actions the product has) and its open state.
      actions: ActionsMenuItem[];
      menuOpen: boolean;
      onMenuOpenChange: (open: boolean) => void;
    }
  // Add product's live preview: the name is not a link, "Detalji" is greyed out and there is no menu.
  | { product: Product; preview: true }
  // A headquarters looking at its branch's products: no link, no Detalji and no menu (the branch's own).
  | { product: Product; preview?: false; readOnly: true };

// One product on the store's My products page (design/my-products/my-products.html): the image (or
// the category's tint and icon) with the discount and the category, the name with its status, the
// date it was added, the description, the price / available / expiry block (the expiry red from two
// days left), "Detalji" and the "⋯" actions menu.
function MyProductCard(props: MyProductCardProps) {
  const { product } = props;
  // The preview shows what restaurants will see: without an image of its own the generic product
  // image (ProductImage's fallback). The list shows the category's tint and icon instead.
  const showImage = Boolean(product.image_url) || props.preview === true;
  const { t, i18n } = useTranslation();
  const categories = t("categories", { returnObjects: true }) as Record<string, string>;
  const original = Number(product.original_price);
  const discounted = Number(product.discounted_price);
  const discount = discountPercent(original, discounted);
  const days = getDaysUntilExpiry(product);
  const expiresSoon = days <= 2;
  const expiry =
    product.status !== "Expired" && days === 0
      ? t("myProducts.expiresToday")
      : product.status !== "Expired" && days === 1
        ? t("myProducts.expiresTomorrow")
        : formatDotDate(product.expiry_date);
  const available = parseFloat(product.available_quantity ?? product.quantity);
  const CategoryIcon = getCategoryIcon(product.category);
  const statusLabel = t(`myProducts.status.${product.status}`, { defaultValue: t(`productStatus.${product.status}`) });

  return (
    <article
      data-testid="product-card"
      className="relative flex flex-col rounded-[20px] border border-[#EEEDEB] bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)]"
    >
      <div
        className={`relative flex h-[150px] items-center justify-center overflow-hidden rounded-t-[19px] ${
          showImage ? "bg-neutral-100" : getCategoryTint(product.category)
        }`}
      >
        {showImage ? (
          <ProductImage imageUrl={product.image_url} alt={product.name} className="h-full w-full object-cover" />
        ) : (
          <CategoryIcon className="h-14 w-14" strokeWidth={1.5} aria-hidden="true" />
        )}
        {discount > 0 && (
          <span
            data-testid="product-discount"
            className="absolute top-3 left-3 flex h-[26px] items-center rounded-full bg-accent-700 px-2.5 text-xs font-extrabold text-white"
          >
            −{discount}%
          </span>
        )}
        <span className="absolute top-3 right-3 flex h-[26px] items-center rounded-full bg-white/90 px-2.5 text-xs font-bold text-neutral-700">
          {categories[product.category] ?? product.category}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-3 px-[18px] pt-4 pb-[18px]">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h2 className="text-[17px] font-extrabold break-words">
              {props.preview || "readOnly" in props ? (
                product.name
              ) : (
                <Link
                  to={`/products/${product.id}`}
                  className="rounded-sm text-neutral-900 hover:text-brand-800 hover:underline hover:underline-offset-[3px] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
                >
                  {product.name}
                </Link>
              )}
            </h2>
            <p className="text-xs text-neutral-600">{t("myProducts.addedOn", { date: formatDotDate(product.created_at) })}</p>
          </div>
          <span
            data-testid="product-status"
            className={`inline-flex h-[26px] shrink-0 items-center rounded-full px-2.5 text-xs font-bold ${PRODUCT_STATUS_STYLES[product.status]}`}
          >
            {statusLabel}
          </span>
        </div>

        {product.description && <p className="line-clamp-2 text-sm leading-[1.45] text-neutral-600">{product.description}</p>}

        <dl className="grid grid-cols-[1fr_auto] gap-2 rounded-[14px] bg-neutral-50 px-3.5 py-3 text-sm">
          <dt className="text-neutral-600">{t("myProducts.price")}</dt>
          <dd className="text-right">
            {discount > 0 && (
              <>
                <span data-testid="product-old-price" className="text-[13px] text-neutral-600 line-through">
                  {formatKm(original, i18n.language)}
                </span>{" "}
              </>
            )}
            <span data-testid="product-price" className="font-extrabold text-accent-700">
              {formatKm(discounted, i18n.language)}
            </span>
          </dd>
          <dt className="text-neutral-600">{t("myProducts.available")}</dt>
          <dd data-testid="product-available" className="text-right font-bold">
            {formatNumber(available, i18n.language, 2, 0)} {product.unit}
          </dd>
          <dt className="text-neutral-600">{t("myProducts.expires")}</dt>
          <dd data-testid="product-expiry" className={`text-right font-bold ${expiresSoon ? "text-danger-700" : "text-neutral-900"}`}>
            {expiry}
          </dd>
        </dl>

        {"readOnly" in props ? null : props.preview ? (
          <span className="mt-auto inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-brand-50 px-4 text-sm font-bold text-brand-800 opacity-60">
            {t("myProducts.details")}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </span>
        ) : (
          <div className="relative mt-auto flex gap-2">
            <Link
              to={`/products/${product.id}`}
              className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-brand-50 px-4 text-sm font-bold text-brand-800 hover:bg-brand-100 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
            >
              {t("myProducts.details")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <ActionsMenu
              label={t("myProducts.moreActions", { name: product.name })}
              menuLabel={t("myProducts.actionsMenu", { name: product.name })}
              items={props.actions}
              open={props.menuOpen}
              onOpenChange={props.onMenuOpenChange}
            />
          </div>
        )}
      </div>
    </article>
  );
}

export default MyProductCard;
