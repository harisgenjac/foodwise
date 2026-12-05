import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Coins, SearchX } from "lucide-react";
import { useFetch } from "../../hooks/useFetch.js";
import { useAdminPage, useAdminSort, useKeepPageInRange } from "../../hooks/useAdminPage.js";
import PageHeader from "../../components/common/PageHeader.js";
import FilterBar, { type ActiveFilter } from "../../components/filters/FilterBar.js";
import FilterDrawer, { FilterPills } from "../../components/filters/FilterDrawer.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import { ADMIN_TABLE } from "../../components/admin/adminTable.js";
import { STATUS_PILL } from "../../components/common/buttonStyles.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import Pagination from "../../components/admin/Pagination.js";
import DataTable, { DataTableSortField, type DataColumn } from "../../components/common/DataTable.js";
import { ADMIN_PAGE_SIZE } from "../../utils/admin.js";
import { formatDisplayDate } from "../../utils/expiry.js";
import { creditMonthEnd, currentCreditMonth, usageBarColor, usagePercent } from "../../utils/credits.js";
import type { AdminCreditUser, Plan } from "../../types/index.js";

// Sortable columns (the server whitelist of GET /admin/credits/overview).
const SORT_KEYS = ["used", "available", "total", "usage"];
const DRAWER_ID = "admin-credits-filters";

// Every store's plan and balance for the current month (restaurants pay no credits). A row opens the user,
// where the ledger and manual adjustments are.
function AdminCreditsPage() {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  // A plan id or "none" (no subscription this month), kept in the URL: the dashboard links to ?plan=none.
  const [searchParams, setSearchParams] = useSearchParams();
  const plan = searchParams.get("plan") ?? "";
  const { page, offset, setPage } = useAdminPage();
  const { sort, dir, toggleSort, setSort } = useAdminSort(SORT_KEYS);
  const { data: users, total, loading, error } = useFetch<AdminCreditUser>("/admin/credits/overview", "users", {
    q,
    plan,
    sort,
    dir,
    limit: ADMIN_PAGE_SIZE,
    offset,
  });
  const { data: plans } = useFetch<Plan>("/admin/credits/plans", "plans", {});
  useKeepPageInRange(page, total, setPage);
  const month = currentCreditMonth();
  const hasActiveFilters = Boolean(q || plan);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const sortState = { sort, dir, onSort: toggleSort, setSort };

  // One URL update, so the plan and the reset to page 1 do not overwrite each other.
  const setPlan = (value: string) => {
    setSearchParams((current) => {
      const params = new URLSearchParams(current);
      if (value) params.set("plan", value);
      else params.delete("plan");
      params.delete("page");
      return params;
    });
  };
  const clearFilters = () => {
    setQ("");
    setPlan("");
  };
  const planLabel = (value: string) =>
    value === "none" ? t("admin.credits.noPlan") : (plans.find((option) => String(option.id) === value)?.name ?? "");
  const activeFilters: ActiveFilter[] = plan
    ? [
        {
          key: "plan",
          label: planLabel(plan),
          removeLabel: t("listFilters.remove", { filter: t("admin.credits.columnPlan") }),
          onRemove: () => setPlan(""),
        },
      ]
    : [];
  const columns: DataColumn<AdminCreditUser>[] = [
    {
      id: "business",
      header: t("admin.credits.columnBusiness"),
      card: "title",
      cell: (row) => (
        <>
          <p className="font-bold text-neutral-900">{row.business_name || row.email}</p>
          {row.business_name && <p className="mt-0.5 text-xs text-neutral-600">{row.email}</p>}
        </>
      ),
    },
    {
      id: "company",
      header: t("admin.credits.columnCompany"),
      className: "hidden lg:table-cell",
      cellClassName: "font-semibold text-brand-800",
      cell: (row) => row.company_name ?? "",
    },
    {
      id: "plan",
      header: t("admin.credits.columnPlan"),
      card: "status",
      cell: (row) =>
        row.has_subscription ? (
          <span className="font-semibold text-neutral-800">{row.plan_name}</span>
        ) : (
          <span className="text-neutral-600">{t("admin.credits.noPlan")}</span>
        ),
      cardCell: (row) => (
        <span
          className={`${STATUS_PILL} ${
            row.has_subscription ? "bg-success-100 text-success-800" : "bg-neutral-100 text-neutral-600"
          }`}
        >
          {row.has_subscription ? row.plan_name : t("admin.credits.noPlan")}
        </span>
      ),
    },
    {
      id: "used",
      header: t("admin.credits.columnUsed"),
      sortKey: "used",
      className: "text-right",
      cellClassName: "tabular-nums",
      cell: (row) => row.used,
    },
    {
      id: "available",
      header: t("admin.credits.columnAvailable"),
      sortKey: "available",
      className: "text-right",
      cellClassName: "font-semibold tabular-nums",
      cell: (row) => row.available,
      cardCell: (row) => <span className="font-semibold tabular-nums">{row.available}</span>,
    },
    {
      id: "total",
      header: t("admin.credits.columnTotal"),
      sortKey: "total",
      className: "text-right",
      cellClassName: "tabular-nums",
      cell: (row) => row.total,
    },
    {
      id: "usage",
      header: t("admin.credits.columnUsage"),
      sortKey: "usage",
      className: "hidden md:table-cell",
      card: "none",
      cell: (row) => {
        const percent = usagePercent(row.used, row.total);
        return (
          <div className="h-2 w-28 overflow-hidden rounded-full bg-neutral-100">
            <div className={`h-full ${usageBarColor(percent)}`} style={{ width: `${percent}%` }} />
          </div>
        );
      },
    },
    {
      id: "pending",
      header: t("admin.credits.columnPending"),
      card: "actions",
      cell: (row) =>
        row.pending_requests > 0 && (
          <Link
            to={`/admin/credit-requests?user_id=${row.id}`}
            onClick={(e) => e.stopPropagation()}
            className={`${STATUS_PILL} bg-warning-100 text-warning-800 hover:bg-warning-200 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300`}
          >
            {t("admin.credits.pendingCount", { count: row.pending_requests })}
          </Link>
        ),
      cardCell: (row) =>
        row.pending_requests > 0 && (
          <Link
            to={`/admin/credit-requests?user_id=${row.id}`}
            className="inline-flex h-11 items-center justify-center rounded-full border border-warning-200 bg-warning-50 text-sm font-bold text-warning-800 hover:bg-warning-100 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
          >
            {t("admin.credits.pendingCount", { count: row.pending_requests })}
          </Link>
        ),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <PageHeader
        icon={Coins}
        title={t("admin.credits.title")}
        subtitle={t("admin.credits.subtitle", {
          from: formatDisplayDate(month),
          to: formatDisplayDate(creditMonthEnd(month)),
        })}
        count={total === null ? undefined : t("admin.credits.count", { count: total })}
        className=""
      />

      <div className="space-y-4">
        <FilterBar
          search={q}
          onSearchChange={(value) => {
            setQ(value);
            setPage(1);
          }}
          searchPlaceholder={t("admin.credits.search")}
          activeFilters={activeFilters}
          onOpenFilters={() => setDrawerOpen(true)}
          filtersOpen={drawerOpen}
          drawerId={DRAWER_ID}
          onClear={clearFilters}
          canClear={hasActiveFilters}
        />
        <DataTableSortField id="admin-credits-sort" columns={columns} sort={sortState} />
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <LoadErrorState />
      ) : users.length === 0 ? (
        <EmptyCard
          icon={hasActiveFilters ? SearchX : Coins}
          title={t("admin.credits.emptyTitle")}
          text={t("admin.credits.emptySubtitle")}
          action={hasActiveFilters ? { label: t("filters.clear"), onClick: clearFilters } : undefined}
        />
      ) : (
        <>
          <DataTable
            {...ADMIN_TABLE}
            label={t("admin.credits.title")}
            rows={users}
            rowKey={(row) => row.id}
            rowHref={(row) => `/admin/users/${row.id}`}
            sort={sortState}
            columns={columns}
          />
          <Pagination total={total ?? 0} limit={ADMIN_PAGE_SIZE} offset={offset} onChange={(next) => setPage(next / ADMIN_PAGE_SIZE + 1)} />
        </>
      )}

      {drawerOpen && (
        <FilterDrawer id={DRAWER_ID} onClose={() => setDrawerOpen(false)} onClear={clearFilters} canClear={hasActiveFilters}>
          <FilterPills
            label={t("admin.credits.columnPlan")}
            options={[
              { value: "", label: t("admin.credits.allPlans") },
              ...plans.map((option) => ({ value: String(option.id), label: option.name })),
              { value: "none", label: t("admin.credits.noPlan") },
            ]}
            value={plan}
            onChange={setPlan}
          />
        </FilterDrawer>
      )}
    </div>
  );
}

export default AdminCreditsPage;
