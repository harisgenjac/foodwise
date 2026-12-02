import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { HandHeart, Package, Pencil, Plus, SearchX, Store, Trash2 } from "lucide-react";
import api, { apiErrorMessage } from "../api/axios.js";
import LoadingSpinner from "../components/LoadingSpinner.js";
import EmptyCard from "../components/common/EmptyCard.js";
import type { ActionsMenuItem } from "../components/common/ActionsMenu.js";
import FilterBar, { type ActiveFilter } from "../components/filters/FilterBar.js";
import FilterDrawer, { FilterPills } from "../components/filters/FilterDrawer.js";
import SortField from "../components/filters/SortField.js";
import MyProductCard from "../components/myProducts/MyProductCard.js";
import LoadErrorState from "../components/product/LoadErrorState.js";
import ConfirmModal from "../components/common/ConfirmModal.js";
import DonateProductModal from "../components/donation/DonateProductModal.js";
import SoldInShopModal from "../components/product/SoldInShopModal.js";
import LoadMore from "../components/LoadMore.js";
import { useFetch } from "../hooks/useFetch.js";
import { usePagedLimit } from "../hooks/usePagedLimit.js";
import { CARD_PAGE_SIZE } from "../utils/pagination.js";
import type { Product } from "../types/index.js";

// The `GET /products/mine` sorts; the server keeps Available products first under each of them.
const SORT_OPTIONS = [
  { value: "newest", label: "filters.sortNewest" },
  { value: "expiry", label: "myProducts.sortExpiry" },
  { value: "price_asc", label: "filters.sortPriceAsc" },
  { value: "price_desc", label: "filters.sortPriceDesc" },
  { value: "discount_desc", label: "filters.sortDiscountDesc" },
] as const;

type SortValue = (typeof SORT_OPTIONS)[number]["value"];

const STATUSES = ["Available", "Sold", "Expired"] as const;
// The expiry filter: within N days (`expiryWithinDays`), "" for any time.
const EXPIRY_OPTIONS = [
  { value: "0", label: "myProducts.expiryToday" },
  { value: "1", label: "myProducts.expiryTomorrow" },
  { value: "3", label: "myProducts.expiry3Days" },
  { value: "7", label: "myProducts.expiry7Days" },
] as const;
const DEFAULT_STATUS = "Available";
const DRAWER_ID = "my-products-filters";

// The store's own products (/my-products, design/my-products/): the header with "Dodaj proizvod", the
// FilterBar (name search, "Filteri" opening the FilterDrawer with category, status and expiry,
// "Očisti", the active filter chips), the sort, the product cards with their "⋯" actions menu (Uredi,
// Prodano u radnji, Prebaci u donacije, Obriši), and "Prikaži još" by 12. The page starts on Available
// products; every filter applies as it changes.
function MyProductsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // ?q= from the header's search field fills the name filter, on load and on every new search.
  const [searchParams] = useSearchParams();
  const q = searchParams.get("q") ?? "";
  const [name, setName] = useState(q);
  const [appliedQ, setAppliedQ] = useState(q);
  if (q !== appliedQ) {
    setAppliedQ(q);
    setName(q);
  }
  const [status, setStatus] = useState<string>(DEFAULT_STATUS);
  const [category, setCategory] = useState("");
  // ?expiry= (the store home's "Ističe danas" card: 0 = today) sets the expiry filter when the page opens.
  const [expiryWithinDays, setExpiryWithinDays] = useState(() =>
    ["0", "1", "3", "7"].includes(searchParams.get("expiry") ?? "") ? searchParams.get("expiry")! : "",
  );
  const [sort, setSort] = useState<SortValue>("newest");
  const [drawerOpen, setDrawerOpen] = useState(false);
  // One actions menu at a time: the id of the product whose menu is open.
  const [menuProductId, setMenuProductId] = useState<number | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [donatingProduct, setDonatingProduct] = useState<Product | null>(null);
  const [shopSaleProduct, setShopSaleProduct] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const categories = t("categories", { returnObjects: true }) as Record<string, string>;

  // 12 at a time; a filter or sort change starts again from the first page, a reload keeps the limit.
  const filters = { name, status, category, expiryWithinDays };
  const query = { ...filters, sort };
  const { limit, loadMore } = usePagedLimit(CARD_PAGE_SIZE, JSON.stringify(query));
  const {
    data: productsList,
    total,
    error,
    loading,
    fetching,
    refetch,
  } = useFetch<Product>("/products/mine", "products", { ...query, limit });

  const handleDelete = async (productId: number) => {
    if (deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/products/${productId}`);
      setSelectedProduct(null);
      refetch();
      toast.success(t("myProducts.deleteSuccess"));
    } catch (err) {
      console.error(err);
      const message = apiErrorMessage(err);
      toast.error(message || t("myProducts.deleteError"));
    } finally {
      setDeleting(false);
    }
  };

  // Removes the search and every filter, the default Available too (as the chip's ×); the sort stays.
  const clearFilters = () => {
    setName("");
    setCategory("");
    setStatus("");
    setExpiryWithinDays("");
  };

  const statusLabel = (value: string) => t(`myProducts.status.${value}`);
  const expiryLabel = (value: string) => t(EXPIRY_OPTIONS.find((option) => option.value === value)?.label ?? "");

  const activeFilters: ActiveFilter[] = [];
  if (category) {
    activeFilters.push({
      key: "category",
      label: categories[category] ?? category,
      removeLabel: t("listFilters.remove", { filter: t("myProducts.filterCategory") }),
      onRemove: () => setCategory(""),
    });
  }
  if (status) {
    activeFilters.push({
      key: "status",
      label: statusLabel(status),
      removeLabel: t("listFilters.remove", { filter: t("myProducts.filterStatus") }),
      onRemove: () => setStatus(""),
    });
  }
  if (expiryWithinDays) {
    activeFilters.push({
      key: "expiry",
      label: expiryLabel(expiryWithinDays),
      removeLabel: t("listFilters.remove", { filter: t("myProducts.filterExpiry") }),
      onRemove: () => setExpiryWithinDays(""),
    });
  }
  const canClear = name.trim() !== "" || activeFilters.length > 0;

  if (loading) {
    return <LoadingSpinner />;
  }

  // The store has no products yet when nothing but the default status (or none) narrows the list.
  const narrowed = Boolean(name.trim() || category || expiryWithinDays || (status && status !== DEFAULT_STATUS));

  // The actions a product has: a shop sale and a donation only while it is on offer.
  const productActions = (product: Product): ActionsMenuItem[] => {
    const onOffer = product.status === "Available";
    const items: ActionsMenuItem[] = [
      { key: "edit", label: t("myProducts.editButton"), icon: Pencil, onSelect: () => navigate(`/edit-product/${product.id}`) },
    ];
    if (onOffer && parseFloat(product.available_quantity ?? "0") > 0) {
      items.push({ key: "shop-sale", label: t("soldInShop.button"), icon: Store, onSelect: () => setShopSaleProduct(product) });
    }
    if (onOffer) {
      items.push({ key: "donate", label: t("myProducts.donate"), icon: HandHeart, onSelect: () => setDonatingProduct(product) });
    }
    items.push({ key: "delete", label: t("myProducts.deleteButton"), icon: Trash2, danger: true, onSelect: () => setSelectedProduct(product) });
    return items;
  };

  return (
    <div className="mx-auto flex max-w-[1136px] flex-col gap-6 pb-10 font-jakarta text-neutral-900">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-800">
            <Package className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-[28px] font-extrabold tracking-[-0.02em]">{t("myProducts.title")}</h1>
            <p className="mt-1 text-[15px] text-neutral-600">{t("myProducts.subtitle")}</p>
          </div>
        </div>
        <Link
          to="/add-product"
          className="inline-flex h-12 items-center gap-2 rounded-full bg-brand-800 px-6 text-[15px] font-bold text-white hover:bg-brand-900 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
        >
          <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
          {t("myProducts.addProductButton")}
        </Link>
      </div>

      <FilterBar
        search={name}
        onSearchChange={setName}
        searchPlaceholder={t("myProducts.searchPlaceholder")}
        activeFilters={activeFilters}
        onOpenFilters={() => setDrawerOpen(true)}
        filtersOpen={drawerOpen}
        drawerId={DRAWER_ID}
        onClear={clearFilters}
        canClear={canClear}
      />

      <SortField id="my-products-sort" value={sort} onChange={setSort} options={SORT_OPTIONS} />

      {error && productsList.length === 0 ? (
        <LoadErrorState />
      ) : productsList.length === 0 ? (
        narrowed ? (
          <EmptyCard
            testId="my-products-empty"
            icon={SearchX}
            title={t("myProducts.noResultsTitle")}
            text={t("myProducts.noResultsSubtitle")}
            action={{ label: t("filters.clear"), onClick: clearFilters }}
          />
        ) : (
          <EmptyCard
            testId="my-products-empty"
            icon={Package}
            title={t("myProducts.noProductsTitle")}
            text={t("myProducts.noProductsSubtitle")}
            link={{ label: t("myProducts.addProductButton"), to: "/add-product" }}
          />
        )
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {productsList.map((product) => (
            <MyProductCard
              key={product.id}
              product={product}
              actions={productActions(product)}
              menuOpen={menuProductId === product.id}
              onMenuOpenChange={(open) => setMenuProductId((current) => (open ? product.id : current === product.id ? null : current))}
            />
          ))}
        </div>
      )}

      <LoadMore pill shown={productsList.length} total={total ?? productsList.length} fetching={fetching} onLoadMore={loadMore} />

      {drawerOpen && (
        <FilterDrawer id={DRAWER_ID} onClose={() => setDrawerOpen(false)} onClear={clearFilters} canClear={canClear}>
          <FilterPills
            label={t("myProducts.filterCategory")}
            options={[
              { value: "", label: t("myProducts.allCategories") },
              ...Object.entries(categories).map(([value, label]) => ({ value, label })),
            ]}
            value={category}
            onChange={setCategory}
          />
          <FilterPills
            label={t("myProducts.filterStatus")}
            options={[{ value: "", label: t("myProducts.allStatuses") }, ...STATUSES.map((value) => ({ value, label: statusLabel(value) }))]}
            value={status}
            onChange={setStatus}
          />
          <FilterPills
            label={t("myProducts.filterExpiry")}
            options={[{ value: "", label: t("myProducts.anyExpiry") }, ...EXPIRY_OPTIONS.map((option) => ({ value: option.value, label: t(option.label) }))]}
            value={expiryWithinDays}
            onChange={setExpiryWithinDays}
          />
        </FilterDrawer>
      )}

      {shopSaleProduct && (
        <SoldInShopModal product={shopSaleProduct} onClose={() => setShopSaleProduct(null)} onRecorded={refetch} />
      )}

      {donatingProduct && (
        <DonateProductModal product={donatingProduct} onClose={() => setDonatingProduct(null)} onDonated={refetch} />
      )}

      {selectedProduct && (
        <ConfirmModal
          variant="danger"
          title={t("myProducts.deleteConfirmation")}
          message={t("myProducts.deleteConfirmationText", { name: selectedProduct.name })}
          confirmLabel={t("myProducts.confirmDeleteButton")}
          cancelLabel={t("myProducts.cancelButton")}
          busy={deleting}
          onConfirm={() => handleDelete(selectedProduct.id)}
          onClose={() => setSelectedProduct(null)}
        />
      )}
    </div>
  );
}

export default MyProductsPage;
