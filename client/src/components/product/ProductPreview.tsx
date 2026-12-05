import { useTranslation } from "react-i18next";
import { Eye } from "lucide-react";
import { useAuth } from "../../context/AuthContext.js";
import MyProductCard from "../myProducts/MyProductCard.js";
import { CARD } from "../form/cardFormStyles.js";
import { toDateInput } from "../../utils/expiry.js";
import type { Product, ProductFormValues } from "../../types/index.js";

interface ProductPreviewProps {
  values: ProductFormValues;
  // On Edit product: the saved product, for its status, when it was added and its available
  // quantity (what orders and shop sales left; the published quantity cannot change there).
  saved?: Product;
}

// The product being added or edited, as the store's My products card shows it (MyProductCard
// `preview`): the status, "Dodano <date>" (today for a new product, the real day for a saved one),
// the price, the available quantity and the expiry. Not interactive.
function ProductPreview({ values, saved }: ProductPreviewProps) {
  const { t } = useTranslation();
  const { user } = useAuth();

  const previewProduct: Product = {
    id: 0,
    store_id: user?.id ?? 0,
    name: values.name || t("product.previewName"),
    description: values.description || t("product.previewDescription"),
    category: values.category || "Other",
    image_url: values.image_url || null,
    original_price: values.original_price || "0",
    discounted_price: values.discounted_price || "0",
    quantity: values.quantity || "0",
    available_quantity: saved?.available_quantity ?? (values.quantity || "0"),
    unit: values.unit || "kom",
    expiry_date: values.expiry_date || toDateInput(new Date()),
    status: saved?.status ?? "Available",
    created_at: saved?.created_at ?? new Date().toISOString(),
    updated_at: saved?.updated_at ?? new Date().toISOString(),
  };

  return (
    <div data-testid="product-preview" className={`p-5 ${CARD}`}>
      <h2 className="flex items-center gap-2 text-[17px] font-extrabold text-neutral-900">
        <Eye className="h-4 w-4 text-brand-800" aria-hidden="true" />
        {t("product.previewTitle")}
      </h2>
      <p className="mb-4 text-[13px] text-neutral-600">{t("product.previewHint")}</p>
      {/* inert keeps the card out of the tab order and the accessibility tree. */}
      <div aria-hidden="true" inert className="pointer-events-none select-none">
        <MyProductCard product={previewProduct} preview />
      </div>
    </div>
  );
}

export default ProductPreview;
