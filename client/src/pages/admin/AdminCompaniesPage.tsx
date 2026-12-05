import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Building2, Plus, SearchX } from "lucide-react";
import { useFetch } from "../../hooks/useFetch.js";
import { useAdminPage, useKeepPageInRange } from "../../hooks/useAdminPage.js";
import PageHeader from "../../components/common/PageHeader.js";
import FilterBar, { type ActiveFilter } from "../../components/filters/FilterBar.js";
import FilterDrawer, { FilterPills } from "../../components/filters/FilterDrawer.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import { ADMIN_TABLE } from "../../components/admin/adminTable.js";
import { BUTTON_PRIMARY, STATUS_PILL } from "../../components/common/buttonStyles.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import Pagination from "../../components/admin/Pagination.js";
import { ADMIN_PAGE_SIZE, formatDateTime } from "../../utils/admin.js";
import type { AdminCompanyListItem } from "../../types/index.js";
import DataTable, { type DataColumn } from "../../components/common/DataTable.js";

const DRAWER_ID = "admin-companies-filters";

// Store chains: each company has a headquarters login and (from the next step) its branches.
function AdminCompaniesPage() {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const [blocked, setBlocked] = useState("");
  const { page, offset, setPage } = useAdminPage();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { data: companies, total, loading, error } = useFetch<AdminCompanyListItem>(
    "/admin/companies",
    "companies",
    { q, blocked, limit: ADMIN_PAGE_SIZE, offset },
  );
  useKeepPageInRange(page, total, setPage);

  const hasActiveFilters = Boolean(q || blocked);
  // Any filter change goes back to the first page.
  const filter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };
  const clearFilters = () => {
    setQ("");
    setBlocked("");
    setPage(1);
  };
  const newCompany = { to: "/admin/companies/new", label: t("admin.companies.newCompany") };
  const activeFilters: ActiveFilter[] = blocked
    ? [
        {
          key: "status",
          label: blocked === "true" ? t("admin.common.blocked") : t("admin.common.active"),
          removeLabel: t("listFilters.remove", { filter: t("admin.companies.columnStatus") }),
          onRemove: () => filter(setBlocked)(""),
        },
      ]
    : [];

  // Phone cards: the company and its headquarters email with the status, the number of branches and
  // the creation date; the card opens the company.
  const columns: DataColumn<AdminCompanyListItem>[] = [
    {
      id: "company",
      header: t("admin.companies.columnCompany"),
      card: "title",
      cell: (company) => (
        <>
          <p className="font-bold text-neutral-900">{company.name}</p>
          <p className="text-xs text-neutral-600">{company.hq_email ?? "—"}</p>
        </>
      ),
    },
    {
      id: "branches",
      header: t("admin.companies.columnBranches"),
      cellClassName: "text-neutral-700 tabular-nums",
      cell: (company) => company.branch_count,
    },
    {
      id: "status",
      header: t("admin.companies.columnStatus"),
      card: "status",
      cell: (company) =>
        company.is_blocked ? (
          <span className={`${STATUS_PILL} bg-danger-50 text-danger-700`}>{t("admin.common.blocked")}</span>
        ) : (
          <span className={`${STATUS_PILL} bg-success-100 text-success-800`}>{t("admin.common.active")}</span>
        ),
    },
    {
      id: "created",
      header: t("admin.companies.columnCreated"),
      className: "hidden md:table-cell",
      cellClassName: "text-neutral-600 tabular-nums",
      cell: (company) => formatDateTime(company.created_at),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          icon={Building2}
          title={t("admin.companies.title")}
          subtitle={t("admin.companies.subtitle")}
          count={total === null ? undefined : t("admin.companies.count", { count: total })}
          className="min-w-0 flex-[1_1_420px]"
        />
        <Link to={newCompany.to} className={BUTTON_PRIMARY}>
          <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
          {newCompany.label}
        </Link>
      </div>

      <FilterBar
        search={q}
        onSearchChange={filter(setQ)}
        searchPlaceholder={t("admin.companies.search")}
        activeFilters={activeFilters}
        onOpenFilters={() => setDrawerOpen(true)}
        filtersOpen={drawerOpen}
        drawerId={DRAWER_ID}
        onClear={clearFilters}
        canClear={hasActiveFilters}
      />

      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <LoadErrorState />
      ) : companies.length === 0 ? (
        hasActiveFilters ? (
          <EmptyCard
            icon={SearchX}
            title={t("admin.companies.noResultsTitle")}
            text={t("admin.companies.noResultsSubtitle")}
            action={{ label: t("filters.clear"), onClick: clearFilters }}
          />
        ) : (
          <EmptyCard
            icon={Building2}
            title={t("admin.companies.emptyTitle")}
            text={t("admin.companies.emptySubtitle")}
            link={newCompany}
          />
        )
      ) : (
        <>
          <DataTable
            {...ADMIN_TABLE}
            label={t("admin.companies.title")}
            rows={companies}
            rowKey={(company) => company.id}
            rowHref={(company) => `/admin/companies/${company.id}`}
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
            label={t("admin.companies.columnStatus")}
            options={[
              { value: "", label: t("admin.users.allStatuses") },
              { value: "false", label: t("admin.common.active") },
              { value: "true", label: t("admin.common.blocked") },
            ]}
            value={blocked}
            onChange={filter(setBlocked)}
          />
        </FilterDrawer>
      )}
    </div>
  );
}

export default AdminCompaniesPage;
