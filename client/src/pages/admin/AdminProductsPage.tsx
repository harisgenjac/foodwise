import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { Package, SearchX, Trash2, X } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import { useFetch } from "../../hooks/useFetch.js";
import { useAdminPage, useAdminSort, useKeepPageInRange } from "../../hooks/useAdminPage.js";
import PageHeader from "../../components/common/PageHeader.js";
import FilterBar, { type ActiveFilter } from "../../components/filters/FilterBar.js";
import FilterDrawer, { FilterPills } from "../../components/filters/FilterDrawer.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import Pagination from "../../components/admin/Pagination.js";
import DataTable, { DataTableSortField, type DataColumn } from "../../components/common/DataTable.js";
import { ADMIN_TABLE } from "../../components/admin/adminTable.js";
import { ROW_BUTTON_DANGER, STATUS_PILL } from "../../components/common/buttonStyles.js";
import ConfirmModal from "../../components/common/ConfirmModal.js";
import { PRODUCT_STATUS_STYLES } from "../../utils/productStatus.js";
import { formatDisplayDate } from "../../utils/expiry.js";
import { ADMIN_PAGE_SIZE } from "../../utils/admin.js";
import { formatMoney } from "../../utils/orders.js";
import { formatPriceNumber } from "../../utils/format.js";
import type { AdminProduct } from "../../types/index.js";

// Sortable columns (the server whitelist of GET /admin/products).
const SORT_KEYS = ["discounted_price", "expiry_date"];
const DRAWER_ID = "admin-products-filters";

function AdminProductsPage() {
  const { t } = useTranslation();
  // Set when coming from a user's page ("User's products").
  const [searchParams, setSearchParams] = useSearchParams();
  const storeId = searchParams.get("store_id") ?? "";
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const { page, offset, setPage } = useAdminPage();
  const { sort, dir, toggleSort, setSort } = useAdminSort(SORT_KEYS);
  const [selected, setSelected] = useState<AdminProduct | null>(null);
  const [busy, setBusy] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { data: products, total, loading, error, refetch } = useFetch<AdminProduct>("/admin/products", "products", {
    q,
    status,
    store_id: storeId,
    sort,
    dir,
    limit: ADMIN_PAGE_SIZE,
    offset,
  });
  useKeepPageInRange(page, total, setPage);

  const statuses = t("productStatus", { returnObjects: true }) as Record<string, string>;
  const units = t("units", { returnObjects: true }) as Record<string, string>;
  const hasActiveFilters = Boolean(q || status);
  const sortState = { sort, dir, onSort: toggleSort, setSort };

  const clearFilters = () => {
    setQ("");
    setStatus("");
    setPage(1);
  };
  const activeFilters: ActiveFilter[] = status
    ? [
        {
          key: "status",
          label: statuses[status] || status,
          removeLabel: t("listFilters.remove", { filter: t("admin.products.columnStatus") }),
          onRemove: () => {
            setStatus("");
            setPage(1);
          },
        },
      ]
    : [];

  const removeProduct = async (reason: string) => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      await api.delete(`/admin/products/${selected.id}`, { data: { reason } });
      toast.success(t("admin.products.removed"));
      setSelected(null);
      refetch();
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("admin.common.actionError"));
    } finally {
      setBusy(false);
    }
  };

  const removeButton = (product: AdminProduct) =>
    product.status !== "Removed" && (
      <button type="button" onClick={() => setSelected(product)} className={ROW_BUTTON_DANGER}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        {t("admin.common.remove")}
      </button>
    );
  // Phone cards: the product and quantity, its status, the store, the price and the expiry date, and
  // Remove as a full-width button.
  const columns: DataColumn<AdminProduct>[] = [
    {
      id: "product",
      header: t("admin.products.columnProduct"),
      card: "title",
      cell: (product) => (
        <>
          <p className="font-bold text-neutral-900">{product.name}</p>
          <p className="text-xs text-neutral-500">
            {t("admin.products.quantity", {
              available: Math.max(parseFloat(product.available_quantity), 0),
              quantity: parseFloat(product.quantity),
              unit: units[product.unit] || product.unit,
            })}
          </p>
        </>
      ),
    },
    {
      id: "store",
      header: t("admin.products.columnStore"),
      cell: (product) => (
        <>
          <Link to={`/admin/users/${product.store_id}`} className="font-semibold text-brand-800 hover:text-brand-900 hover:underline">
            {product.business_name || product.store_email}
          </Link>
          {product.store_is_blocked && <p className="text-xs font-semibold text-danger-700">{t("admin.products.storeBlocked")}</p>}
        </>
      ),
    },
    {
      id: "price",
      header: t("admin.products.columnPrice"),
      sortKey: "discounted_price",
      className: "hidden md:table-cell",
      cell: (product) => (
        <>
          <span className="font-semibold text-accent-700">{formatMoney(product.discounted_price)}</span>
          <span className="ml-1 text-xs text-neutral-600 line-through">{formatPriceNumber(product.original_price)}</span>
        </>
      ),
    },
    {
      id: "expiry",
      header: t("admin.products.columnExpiry"),
      sortKey: "expiry_date",
      className: "hidden md:table-cell",
      cellClassName: "text-neutral-600",
      cell: (product) => formatDisplayDate(product.expiry_date),
    },
    {
      id: "status",
      header: t("admin.products.columnStatus"),
      card: "status",
      cell: (product) => (
        <span className={`${STATUS_PILL} ${PRODUCT_STATUS_STYLES[product.status]}`}>
          {statuses[product.status] || product.status}
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      card: "actions",
      cellClassName: "text-right",
      cell: (product) => removeButton(product),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <PageHeader
        icon={Package}
        title={t("admin.products.title")}
        subtitle={t("admin.products.subtitle")}
        count={total === null ? undefined : t("admin.products.count", { count: total })}
        className=""
      />

      {storeId && (
        <p className="flex items-center justify-between gap-3 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-800">
          {t("admin.products.filteredByUser")}
          <button
            type="button"
            onClick={() => {
              setSearchParams({});
            }}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-full px-3 font-bold hover:bg-brand-100 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            {t("admin.products.showAll")}
          </button>
        </p>
      )}

      <div className="space-y-4">
        <FilterBar
          search={q}
          onSearchChange={(value) => {
            setQ(value);
            setPage(1);
          }}
          searchPlaceholder={t("admin.products.search")}
          activeFilters={activeFilters}
          onOpenFilters={() => setDrawerOpen(true)}
          filtersOpen={drawerOpen}
          drawerId={DRAWER_ID}
          onClear={clearFilters}
          canClear={hasActiveFilters}
        />
        <DataTableSortField id="admin-products-sort" columns={columns} sort={sortState} />
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <LoadErrorState />
      ) : products.length === 0 ? (
        hasActiveFilters || storeId ? (
          <EmptyCard
            icon={SearchX}
            title={t("admin.products.noResultsTitle")}
            text={t("admin.products.noResultsSubtitle")}
            action={hasActiveFilters ? { label: t("filters.clear"), onClick: clearFilters } : undefined}
          />
        ) : (
          <EmptyCard icon={Package} title={t("admin.products.emptyTitle")} text={t("admin.products.emptySubtitle")} />
        )
      ) : (
        <>
          <DataTable
            {...ADMIN_TABLE}
            label={t("admin.products.title")}
            rows={products}
            rowKey={(product) => product.id}
            sort={sortState}
            columns={columns}
          />
          <Pagination total={total ?? 0} limit={ADMIN_PAGE_SIZE} offset={offset} onChange={(next) => setPage(next / ADMIN_PAGE_SIZE + 1)} />
        </>
      )}

      {drawerOpen && (
        <FilterDrawer id={DRAWER_ID} onClose={() => setDrawerOpen(false)} onClear={clearFilters} canClear={hasActiveFilters}>
          <FilterPills
            label={t("admin.products.columnStatus")}
            options={[
              { value: "", label: t("admin.products.allStatuses") },
              ...Object.entries(statuses).map(([value, label]) => ({ value, label })),
            ]}
            value={status}
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          />
        </FilterDrawer>
      )}

      {selected && (
        <ConfirmModal
          variant="danger"
          reason
          title={t("admin.products.removeTitle")}
          message={t("admin.products.removeText", { name: selected.name })}
          confirmLabel={t("admin.common.remove")}
          cancelLabel={t("admin.common.cancel")}
          busy={busy}
          onConfirm={removeProduct}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

export default AdminProductsPage;
