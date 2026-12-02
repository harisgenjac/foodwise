import { useState, useEffect } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { Clock, MapPin, Phone, SearchX, Store, Trash2 } from "lucide-react";
import api, { apiErrorMessage } from "../api/axios.js";
import { useAuth } from "../context/AuthContext.js";
import LoadingSpinner from "../components/LoadingSpinner.js";
import Breadcrumbs, { BreadcrumbPlaceholder } from "../components/Breadcrumbs.js";
import type { BreadcrumbItem } from "../components/Breadcrumbs.js";
import EmptyState from "../components/product/EmptyState.js";
import ConfirmModal from "../components/common/ConfirmModal.js";
import DonateProductModal from "../components/donation/DonateProductModal.js";
import SoldInShopModal from "../components/product/SoldInShopModal.js";
import ShopSalesCard from "../components/product/ShopSalesCard.js";
import { hoursText } from "../utils/schedule.js";
import ChainLabel from "../components/store/ChainLabel.js";
import RestaurantProductView from "../components/productPage/RestaurantProductView.js";
import StoreProductHero from "../components/productPage/StoreProductHero.js";
import StockCard from "../components/productPage/StockCard.js";
import type { Product } from "../types/index.js";

// The product page (/products/:id). A restaurant gets its own view (RestaurantProductView,
// design/product-details/: the hero with the amount and "Dodaj u korpu", the details toggles, the
// store's other offers and the cart bar); a store gets design/my-product-details/: the dark hero
// (StoreProductHero) with the owner's actions (Edit, move to donations, sold in shop, delete), the
// "Stanje zaliha" card (StockCard) and the shop sales; another store sees it read-only with the
// store's contact.
function ProductDetailsPage() {
  const { user } = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [donating, setDonating] = useState(false);
  const [sellingInShop, setSellingInShop] = useState(false);
  // Changes after a "Sold in shop" entry, so the list of entries loads again.
  const [shopSalesKey, setShopSalesKey] = useState(0);
  const { t } = useTranslation();
  const units = t("units", { returnObjects: true }) as Record<string, string>;

  const fetchProduct = async () => {
    try {
      const response = await api.get("/products/" + id);
      const data: Product = response.data.product;
      setProduct(data);
    } catch (err) {
      console.error("Error fetching product:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/products/${id}`);
      toast.success(t("myProducts.deleteSuccess"));
      navigate("/my-products");
    } catch (err) {
      console.error(err);
      const message = apiErrorMessage(err);
      toast.error(message || t("myProducts.deleteError"));
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    fetchProduct();
  }, [id]);

  const isStore = user?.role === "STORE";
  const isRestaurant = user?.role === "RESTAURANT";
  const page = "mx-auto flex max-w-[1100px] flex-col gap-6 pb-10 font-jakarta text-neutral-900";
  // A restaurant that opened the product from a store profile sees it under that store (link state from StoreDetailsPage).
  const fromStore =
    isRestaurant && (location.state as { fromStore?: boolean } | null)?.fromStore === true;
  const section: BreadcrumbItem = isStore
    ? { label: t("sidebar.myProducts"), to: "/my-products" }
    : fromStore
      ? { label: t("sidebar.stores"), to: "/stores" }
      : { label: t("sidebar.search"), to: "/search" };

  if (loading) {
    return (
      <div className={page}>
        <Breadcrumbs items={[section, { label: <BreadcrumbPlaceholder /> }]} />
        <LoadingSpinner />
      </div>
    );
  }

  if (!product) {
    return (
      <div className={page}>
        <Breadcrumbs items={[section]} />
        <EmptyState
          icon={SearchX}
          title={t("myProducts.productNotFoundTitle")}
          subtitle={t("myProducts.notFoundSubtitle")}
          action={{
            to: isStore ? "/my-products" : "/search",
            label: t("myProducts.backToList"),
          }}
        />
      </div>
    );
  }

  const unit = units[product.unit] || product.unit;
  const isOwner = isStore && product.store_id === user?.id;
  const storePickupHours = hoursText(product.store_pickup_schedule, t);
  const quantity = parseFloat(product.quantity);
  const available = parseFloat(product.available_quantity ?? product.quantity);
  // The owner also sees what it sold in its own shop; for restaurants that is part of "ordered".
  const soldInShop = isOwner ? parseFloat(product.sold_in_shop ?? "0") : 0;
  // What the till sold of Pending orders: the store must still reduce or reject them.
  const shopShortage = isOwner ? parseFloat(product.shop_shortage ?? "0") : 0;
  const inOrders = Math.max(quantity - available - soldInShop, 0);
  // The server refuses to delete Sold, Expired or Removed products.
  const canDelete = product.status === "Available";
  const breadcrumbs: BreadcrumbItem[] =
    fromStore && product.business_name
      ? [section, { label: product.business_name, to: `/stores/${product.store_id}` }, { label: product.name }]
      : [section, { label: product.name }];

  if (isRestaurant) {
    return (
      <div className={page}>
        <Breadcrumbs items={breadcrumbs} />
        <RestaurantProductView product={product} />
      </div>
    );
  }

  const canSell = isOwner && product.status === "Available" && available > 0;

  return (
    <div className={page}>
      <Breadcrumbs items={breadcrumbs} />

      <StoreProductHero
        product={product}
        actions={
          isOwner
            ? {
                onDonate: canSell ? () => setDonating(true) : undefined,
                onSellInShop: canSell ? () => setSellingInShop(true) : undefined,
                onDelete: canDelete ? () => setShowDeleteConfirm(true) : undefined,
              }
            : null
        }
      />

      <StockCard
        unit={product.unit}
        total={quantity}
        available={available}
        ordered={inOrders}
        soldInShop={isOwner ? soldInShop : undefined}
        shopShortage={shopShortage}
      />

      {!isOwner && (
        <section className="rounded-[20px] border border-[#EEEDEB] bg-white p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)] sm:p-7">
          <h2 className="mb-4 flex items-center gap-2 text-xl font-extrabold text-neutral-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-800">
              <Store className="h-4 w-4" strokeWidth={2} />
            </span>
            {t("myProducts.store")}
          </h2>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <p className="text-lg font-bold text-neutral-900">
                {product.business_name || "-"}
              </p>
              <ChainLabel company={product.company_name} />
              {(product.store_address || product.city) && (
                <p className="flex items-center gap-2 text-sm text-neutral-600">
                  <MapPin className="h-4 w-4 shrink-0 text-neutral-500" />
                  {[product.store_address, product.city].filter(Boolean).join(", ")}
                </p>
              )}
              {product.store_phone && (
                <a
                  href={`tel:${product.store_phone}`}
                  className="flex w-fit items-center gap-2 text-sm font-medium text-brand-800 hover:underline"
                >
                  <Phone className="h-4 w-4 shrink-0 text-neutral-500" />
                  {product.store_phone}
                </a>
              )}
              {storePickupHours && (
                <p className="flex items-center gap-2 text-sm text-neutral-600">
                  <Clock className="h-4 w-4 shrink-0 text-neutral-500" />
                  {t("orders.pickupHours")}: {storePickupHours}
                </p>
              )}
            </div>

          </div>
        </section>
      )}

      {isOwner && <ShopSalesCard productId={product.id} unit={unit} reloadKey={shopSalesKey} />}

      {sellingInShop && (
        <SoldInShopModal
          product={product}
          onClose={() => setSellingInShop(false)}
          onRecorded={() => {
            setShopSalesKey((key) => key + 1);
            fetchProduct();
          }}
        />
      )}

      {donating && (
        <DonateProductModal
          product={product}
          onClose={() => setDonating(false)}
          onDonated={() => navigate("/donate-food")}
        />
      )}

      {showDeleteConfirm && (
        <ConfirmModal
          variant="danger"
          layout="start"
          icon={Trash2}
          title={t("myProducts.deleteDialog.title", { name: product.name })}
          message={t("myProducts.deleteDialog.text")}
          confirmLabel={t("myProducts.deleteDialog.confirm")}
          cancelLabel={t("common.cancel")}
          busy={deleting}
          onConfirm={handleDelete}
          onClose={() => setShowDeleteConfirm(false)}
        />
      )}

    </div>
  );
}

export default ProductDetailsPage;
