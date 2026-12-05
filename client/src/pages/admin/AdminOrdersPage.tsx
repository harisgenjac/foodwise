import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { Ban, ReceiptText, SearchX, X, MessageSquareWarning } from "lucide-react";
import api from "../../api/axios.js";
import { useFetch } from "../../hooks/useFetch.js";
import { useAdminPage, useAdminSort, useKeepPageInRange } from "../../hooks/useAdminPage.js";
import PageHeader from "../../components/common/PageHeader.js";
import FilterBar, { type ActiveFilter } from "../../components/filters/FilterBar.js";
import FilterDrawer, { FilterPills } from "../../components/filters/FilterDrawer.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import { ADMIN_TABLE } from "../../components/admin/adminTable.js";
import { BUTTON_SECONDARY, ROW_BUTTON_DANGER, STATUS_PILL } from "../../components/common/buttonStyles.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import Pagination from "../../components/admin/Pagination.js";
import DataTable, { DataTableSortField, type DataColumn } from "../../components/common/DataTable.js";
import AdminCancelOrderModal, { ADMIN_CANCELLABLE } from "../../components/admin/AdminCancelOrderModal.js";
import { ADMIN_PAGE_SIZE, formatDateTime } from "../../utils/admin.js";
import { formatMoney, formatOrderCode, itemsSummary, orderPill } from "../../utils/orders.js";
import type { AdminOrder } from "../../types/index.js";

// Sortable columns (the server whitelist of GET /admin/orders).
const SORT_KEYS = ["pickup_at"];
const DRAWER_ID = "admin-orders-filters";

// Every order on the platform: search by product, business (name or email) or code, filter by
// status or by a user (from the user's page), and cancel an open order with a reason.
function AdminOrdersPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const userId = searchParams.get("user_id") ?? "";
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const { page, offset, setPage } = useAdminPage();
  const { sort, dir, toggleSort, setSort } = useAdminSort(SORT_KEYS);
  const [selected, setSelected] = useState<AdminOrder | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { data: orders, total, loading, error, refetch } = useFetch<AdminOrder>("/admin/orders", "orders", {
    q,
    status,
    user_id: userId,
    sort,
    dir,
    limit: ADMIN_PAGE_SIZE,
    offset,
  });
  useKeepPageInRange(page, total, setPage);

  const statuses = t("orderStatus", { returnObjects: true }) as Record<string, string>;
  const hasActiveFilters = Boolean(q || status);
  const sortState = { sort, dir, onSort: toggleSort, setSort };
  const filter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };
  const clearFilters = () => {
    setQ("");
    setStatus("");
    setPage(1);
  };
  const activeFilters: ActiveFilter[] = status
    ? [
        {
          key: "status",
          label: statuses[status] ?? status,
          removeLabel: t("listFilters.remove", { filter: t("admin.orders.columnStatus") }),
          onRemove: () => filter(setStatus)(""),
        },
      ]
    : [];

  const cancelButton = (order: AdminOrder) =>
    ADMIN_CANCELLABLE.includes(order.status) && (
      <button type="button" onClick={() => setSelected(order)} className={ROW_BUTTON_DANGER}>
        <Ban className="h-4 w-4" aria-hidden="true" />
        {t("admin.orders.cancel")}
      </button>
    );

  // Phone cards: the code with the items and total, the status, both businesses and the pickup,
  // and Cancel as a full-width button.
  const columns: DataColumn<AdminOrder>[] = [
    {
      id: "order",
      header: t("admin.orders.columnOrder"),
      card: "title",
      cell: (order) => (
        <>
          <Link to={`/admin/orders/${order.id}`} className="font-bold text-brand-800 hover:text-brand-900 hover:underline">
            {formatOrderCode(order.code)}
          </Link>
          <p className="max-w-xs truncate text-xs text-neutral-600">{itemsSummary(order, t)}</p>
          <p className="text-xs font-bold text-neutral-800">{formatMoney(order.total)}</p>
        </>
      ),
    },
    {
      id: "store",
      header: t("admin.orders.columnStore"),
      className: "hidden md:table-cell",
      cell: (order) => (
        <Link to={`/admin/users/${order.store_id}`} className="font-semibold text-brand-800 hover:text-brand-900 hover:underline">
          {order.store_name || order.store_email}
        </Link>
      ),
    },
    {
      id: "restaurant",
      header: t("admin.orders.columnRestaurant"),
      className: "hidden md:table-cell",
      cell: (order) => (
        <Link to={`/admin/users/${order.restaurant_id}`} className="font-semibold text-brand-800 hover:text-brand-900 hover:underline">
          {order.restaurant_name || order.restaurant_email}
        </Link>
      ),
    },
    {
      id: "pickup",
      header: t("admin.orders.columnPickup"),
      sortKey: "pickup_at",
      className: "hidden lg:table-cell",
      cellClassName: "whitespace-nowrap text-neutral-600 tabular-nums",
      cell: (order) => formatDateTime(order.pickup_at),
    },
    {
      id: "status",
      header: t("admin.orders.columnStatus"),
      card: "status",
      cell: (order) => (
        <span className={`${STATUS_PILL} ${orderPill(t, order).className}`}>
          {orderPill(t, order).label}
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      card: "actions",
      cellClassName: "text-right",
      cell: (order) => cancelButton(order),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          icon={ReceiptText}
          title={t("admin.orders.title")}
          subtitle={t("admin.orders.subtitle")}
          count={total === null ? undefined : t("admin.orders.count", { count: total })}
          className="min-w-0 flex-[1_1_420px]"
        />
        <Link to="/admin/problems" className={BUTTON_SECONDARY}>
          <MessageSquareWarning className="h-[18px] w-[18px]" aria-hidden="true" />
          {t("admin.orders.problemsLink")}
        </Link>
      </div>

      {userId && (
        <p className="flex items-center justify-between gap-3 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-800">
          {t("admin.orders.filteredByUser")}
          <button
            type="button"
            onClick={() => setSearchParams({})}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-full px-3 font-bold hover:bg-brand-100 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            {t("admin.orders.showAll")}
          </button>
        </p>
      )}

      <div className="space-y-4">
        <FilterBar
          search={q}
          onSearchChange={filter(setQ)}
          searchPlaceholder={t("admin.orders.search")}
          activeFilters={activeFilters}
          onOpenFilters={() => setDrawerOpen(true)}
          filtersOpen={drawerOpen}
          drawerId={DRAWER_ID}
          onClear={clearFilters}
          canClear={hasActiveFilters}
        />
        <DataTableSortField id="admin-orders-sort" columns={columns} sort={sortState} />
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <LoadErrorState />
      ) : orders.length === 0 ? (
        hasActiveFilters || userId ? (
          <EmptyCard
            icon={SearchX}
            title={t("admin.orders.noResultsTitle")}
            text={t("admin.orders.noResultsSubtitle")}
            action={hasActiveFilters ? { label: t("filters.clear"), onClick: clearFilters } : undefined}
          />
        ) : (
          <EmptyCard icon={ReceiptText} title={t("admin.orders.emptyTitle")} text={t("admin.orders.emptySubtitle")} />
        )
      ) : (
        <>
          <DataTable
            {...ADMIN_TABLE}
            label={t("admin.orders.title")}
            rows={orders}
            rowKey={(order) => order.id}
            sort={sortState}
            columns={columns}
          />
          <Pagination
            total={total ?? 0}
            limit={ADMIN_PAGE_SIZE}
            offset={offset}
            onChange={(next) => setPage(next / ADMIN_PAGE_SIZE + 1)}
          />
        </>
      )}

      {drawerOpen && (
        <FilterDrawer id={DRAWER_ID} onClose={() => setDrawerOpen(false)} onClear={clearFilters} canClear={hasActiveFilters}>
          <FilterPills
            label={t("admin.orders.columnStatus")}
            options={[
              { value: "", label: t("admin.orders.allStatuses") },
              ...Object.entries(statuses).map(([value, label]) => ({ value, label })),
            ]}
            value={status}
            onChange={filter(setStatus)}
          />
        </FilterDrawer>
      )}

      {selected && (
        <AdminCancelOrderModal
          order={selected}
          storeName={selected.store_name || selected.store_email}
          onClose={() => setSelected(null)}
          onCancelled={() => {
            setSelected(null);
            refetch();
          }}
        />
      )}
    </div>
  );
}

export default AdminOrdersPage;
