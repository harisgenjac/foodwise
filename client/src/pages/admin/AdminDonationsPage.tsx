import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { HeartHandshake, SearchX, Trash2, X } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import { useFetch } from "../../hooks/useFetch.js";
import { useAdminPage, useAdminSort, useKeepPageInRange } from "../../hooks/useAdminPage.js";
import { useDonationLabels } from "../../hooks/useDonationLabels.js";
import PageHeader from "../../components/common/PageHeader.js";
import FilterBar, { type ActiveFilter } from "../../components/filters/FilterBar.js";
import FilterDrawer, { FilterPills } from "../../components/filters/FilterDrawer.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import { ADMIN_TABLE } from "../../components/admin/adminTable.js";
import { ROW_BUTTON_DANGER, STATUS_PILL } from "../../components/common/buttonStyles.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import Pagination from "../../components/admin/Pagination.js";
import DataTable, { DataTableSortField, type DataColumn } from "../../components/common/DataTable.js";
import ConfirmModal from "../../components/common/ConfirmModal.js";
import { DONATION_STATUS_STYLES, DONATION_TYPE_STYLES } from "../../utils/donations.js";
import { formatDisplayDate } from "../../utils/expiry.js";
import { ADMIN_PAGE_SIZE } from "../../utils/admin.js";
import type { AdminDonation } from "../../types/index.js";

// Sortable columns (the server whitelist of GET /admin/donations).
const SORT_KEYS = ["expiry_date"];
const DRAWER_ID = "admin-donations-filters";

function AdminDonationsPage() {
  const { t } = useTranslation();
  const labels = useDonationLabels();
  // Set when coming from a user's page ("User's donations").
  const [searchParams, setSearchParams] = useSearchParams();
  const donorId = searchParams.get("donor_id") ?? "";
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const { page, offset, setPage } = useAdminPage();
  const { sort, dir, toggleSort, setSort } = useAdminSort(SORT_KEYS);
  const [selected, setSelected] = useState<AdminDonation | null>(null);
  const [busy, setBusy] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { data: donations, total, loading, error, refetch } = useFetch<AdminDonation>("/admin/donations", "donations", {
    q,
    status,
    type,
    donor_id: donorId,
    sort,
    dir,
    limit: ADMIN_PAGE_SIZE,
    offset,
  });
  useKeepPageInRange(page, total, setPage);

  const hasActiveFilters = Boolean(q || status || type);
  const filter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };
  const clearFilters = () => {
    setQ("");
    setStatus("");
    setType("");
    setPage(1);
  };
  const sortState = { sort, dir, onSort: toggleSort, setSort };
  const activeFilters: ActiveFilter[] = [];
  if (type) {
    activeFilters.push({
      key: "type",
      label: labels.typeBadges[type as AdminDonation["donation_type"]] ?? type,
      removeLabel: t("listFilters.remove", { filter: t("admin.donations.columnType") }),
      onRemove: () => filter(setType)(""),
    });
  }
  if (status) {
    activeFilters.push({
      key: "status",
      label: labels.statuses[status as AdminDonation["status"]] ?? status,
      removeLabel: t("listFilters.remove", { filter: t("admin.donations.columnStatus") }),
      onRemove: () => filter(setStatus)(""),
    });
  }

  const removeDonation = async (reason: string) => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      await api.delete(`/admin/donations/${selected.id}`, { data: { reason } });
      toast.success(t("admin.donations.removed"));
      setSelected(null);
      refetch();
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("admin.common.actionError"));
    } finally {
      setBusy(false);
    }
  };

  const removeButton = (donation: AdminDonation) =>
    donation.status !== "Removed" && (
      <button type="button" onClick={() => setSelected(donation)} className={ROW_BUTTON_DANGER}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        {t("admin.common.remove")}
      </button>
    );
  // Phone cards: the donation (quantity, category) and its status, the donor, the type and the last
  // day, and Remove as a full-width button.
  const columns: DataColumn<AdminDonation>[] = [
    {
      id: "donation",
      header: t("admin.donations.columnDonation"),
      card: "title",
      cell: (donation) => (
        <>
          <p className="font-bold text-neutral-900">{donation.name}</p>
          <p className="text-xs text-neutral-600">
            {parseFloat(donation.quantity)} {labels.units[donation.unit] || donation.unit}
            {" · "}
            {labels.categories[donation.category] || donation.category}
          </p>
        </>
      ),
    },
    {
      id: "donor",
      header: t("admin.donations.columnDonor"),
      cell: (donation) => (
        <Link to={`/admin/users/${donation.donor_id}`} className="font-semibold text-brand-800 hover:text-brand-900 hover:underline">
          {donation.business_name || donation.donor_email}
        </Link>
      ),
    },
    {
      id: "type",
      header: t("admin.donations.columnType"),
      className: "hidden md:table-cell",
      cell: (donation) => (
        <span className={`${STATUS_PILL} ${DONATION_TYPE_STYLES[donation.donation_type]}`}>
          {labels.typeBadges[donation.donation_type]}
        </span>
      ),
    },
    {
      id: "expiry",
      header: t("admin.donations.columnExpiry"),
      sortKey: "expiry_date",
      className: "hidden md:table-cell",
      cellClassName: "text-neutral-600",
      cell: (donation) => formatDisplayDate(donation.expiry_date),
    },
    {
      id: "status",
      header: t("admin.donations.columnStatus"),
      card: "status",
      cell: (donation) => (
        <span className={`${STATUS_PILL} ${DONATION_STATUS_STYLES[donation.status]}`}>
          {labels.statuses[donation.status] || donation.status}
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      card: "actions",
      cellClassName: "text-right",
      cell: (donation) => removeButton(donation),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <PageHeader
        icon={HeartHandshake}
        title={t("admin.donations.title")}
        subtitle={t("admin.donations.subtitle")}
        count={total === null ? undefined : t("admin.donations.count", { count: total })}
        className=""
      />

      {donorId && (
        <p className="flex items-center justify-between gap-3 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-800">
          {t("admin.donations.filteredByUser")}
          <button
            type="button"
            onClick={() => {
              setSearchParams({});
            }}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-full px-3 font-bold hover:bg-brand-100 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            {t("admin.donations.showAll")}
          </button>
        </p>
      )}

      <div className="space-y-4">
        <FilterBar
          search={q}
          onSearchChange={filter(setQ)}
          searchPlaceholder={t("admin.donations.search")}
          activeFilters={activeFilters}
          onOpenFilters={() => setDrawerOpen(true)}
          filtersOpen={drawerOpen}
          drawerId={DRAWER_ID}
          onClear={clearFilters}
          canClear={hasActiveFilters}
        />
        <DataTableSortField id="admin-donations-sort" columns={columns} sort={sortState} />
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <LoadErrorState />
      ) : donations.length === 0 ? (
        hasActiveFilters || donorId ? (
          <EmptyCard
            icon={SearchX}
            title={t("admin.donations.noResultsTitle")}
            text={t("admin.donations.noResultsSubtitle")}
            action={hasActiveFilters ? { label: t("filters.clear"), onClick: clearFilters } : undefined}
          />
        ) : (
          <EmptyCard icon={HeartHandshake} title={t("admin.donations.emptyTitle")} text={t("admin.donations.emptySubtitle")} />
        )
      ) : (
        <>
          <DataTable
            {...ADMIN_TABLE}
            label={t("admin.donations.title")}
            rows={donations}
            rowKey={(donation) => donation.id}
            sort={sortState}
            columns={columns}
          />
          <Pagination total={total ?? 0} limit={ADMIN_PAGE_SIZE} offset={offset} onChange={(next) => setPage(next / ADMIN_PAGE_SIZE + 1)} />
        </>
      )}

      {drawerOpen && (
        <FilterDrawer id={DRAWER_ID} onClose={() => setDrawerOpen(false)} onClear={clearFilters} canClear={hasActiveFilters}>
          <FilterPills
            label={t("admin.donations.columnType")}
            options={[
              { value: "", label: t("admin.donations.allTypes") },
              ...Object.entries(labels.typeBadges).map(([value, label]) => ({ value, label })),
            ]}
            value={type}
            onChange={filter(setType)}
          />
          <FilterPills
            label={t("admin.donations.columnStatus")}
            options={[
              { value: "", label: t("admin.donations.allStatuses") },
              ...Object.entries(labels.statuses).map(([value, label]) => ({ value, label })),
            ]}
            value={status}
            onChange={filter(setStatus)}
          />
        </FilterDrawer>
      )}

      {selected && (
        <ConfirmModal
          variant="danger"
          reason
          title={t("admin.donations.removeTitle")}
          message={t("admin.donations.removeText", { name: selected.name })}
          confirmLabel={t("admin.common.remove")}
          cancelLabel={t("admin.common.cancel")}
          busy={busy}
          onConfirm={removeDonation}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

export default AdminDonationsPage;
