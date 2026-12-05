import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown, MapPin, SearchX, UserPlus, Users } from "lucide-react";
import { useFetch } from "../../hooks/useFetch.js";
import { useAdminPage, useAdminSort, useKeepPageInRange } from "../../hooks/useAdminPage.js";
import { useCities } from "../../hooks/useCities.js";
import PageHeader from "../../components/common/PageHeader.js";
import FilterBar, { type ActiveFilter } from "../../components/filters/FilterBar.js";
import FilterDrawer, { FilterField, FilterPills } from "../../components/filters/FilterDrawer.js";
import { FILTER_SELECT_CLASS } from "../../components/filters/SortField.js";
import CitySelect from "../../components/form/CitySelect.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import { ADMIN_TABLE } from "../../components/admin/adminTable.js";
import { BUTTON_PRIMARY, STATUS_PILL } from "../../components/common/buttonStyles.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import Pagination from "../../components/admin/Pagination.js";
import DataTable, { DataTableSortField, type DataColumn } from "../../components/common/DataTable.js";
import {
  ADMIN_PAGE_SIZE,
  ROLES,
  ROLE_STYLES,
  accountName,
  formatDateTime,
  isEffectivelyBlocked,
} from "../../utils/admin.js";
import { getAccountSetup } from "../../utils/accountSetup.js";
import type { User } from "../../types/index.js";

// Sortable columns (the server whitelist of GET /admin/users).
const SORT_KEYS = ["created_at"];
const DRAWER_ID = "admin-users-filters";

function AdminUsersPage() {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [blocked, setBlocked] = useState("");
  const [cityId, setCityId] = useState("");
  const { page, offset, setPage } = useAdminPage();
  const { sort, dir, toggleSort, setSort } = useAdminSort(SORT_KEYS);
  const sortState = { sort, dir, onSort: toggleSort, setSort };
  const { cities } = useCities();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { data: users, total, loading, error } = useFetch<User>("/admin/users", "users", {
    q,
    role,
    blocked,
    city_id: cityId,
    sort,
    dir,
    limit: ADMIN_PAGE_SIZE,
    offset,
  });
  useKeepPageInRange(page, total, setPage);

  const roles = t("admin.roles", { returnObjects: true }) as Record<string, string>;
  const hasActiveFilters = Boolean(q || role || blocked || cityId);
  // Any filter change goes back to the first page.
  const filter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };
  const clearFilters = () => {
    setQ("");
    setRole("");
    setBlocked("");
    setCityId("");
    setPage(1);
  };

  const activeFilters: ActiveFilter[] = [];
  if (role) {
    activeFilters.push({
      key: "role",
      label: roles[role] ?? role,
      removeLabel: t("listFilters.remove", { filter: t("admin.users.columnRole") }),
      onRemove: () => filter(setRole)(""),
    });
  }
  if (blocked) {
    activeFilters.push({
      key: "status",
      label: blocked === "true" ? t("admin.common.blocked") : t("admin.common.active"),
      removeLabel: t("listFilters.remove", { filter: t("admin.users.columnStatus") }),
      onRemove: () => filter(setBlocked)(""),
    });
  }
  if (cityId) {
    activeFilters.push({
      key: "city",
      label: cities.find((city) => String(city.id) === cityId)?.name ?? "",
      removeLabel: t("listFilters.remove", { filter: t("cities.label") }),
      onRemove: () => filter(setCityId)(""),
    });
  }

  // Phone cards: the account (name, email, company) and its status, the role, city and creation date.
  const columns: DataColumn<User>[] = [
    {
      id: "user",
      header: t("admin.users.columnUser"),
      card: "title",
      cell: (user) => (
        <>
          <p className="font-bold text-neutral-900">{accountName(user)}</p>
          <p className="text-xs text-neutral-600">{user.email}</p>
          {user.company_name && <p className="text-xs font-semibold text-brand-800">{user.company_name}</p>}
        </>
      ),
    },
    {
      id: "role",
      header: t("admin.users.columnRole"),
      cell: (user) => (
        <span className={`${STATUS_PILL} ${ROLE_STYLES[user.role]}`}>{roles[user.role]}</span>
      ),
    },
    {
      id: "city",
      header: t("admin.users.columnCity"),
      className: "hidden md:table-cell",
      cellClassName: "text-neutral-600",
      cell: (user) => user.city || "—",
    },
    {
      id: "status",
      header: t("admin.users.columnStatus"),
      card: "status",
      cell: (user) => (
        <>
          {user.deactivated_at && !isEffectivelyBlocked(user) ? (
            <span className={`${STATUS_PILL} bg-neutral-100 text-neutral-600`}>
              {t("company.branchStatus.deactivated")}
            </span>
          ) : isEffectivelyBlocked(user) ? (
            <span className={`${STATUS_PILL} bg-danger-50 text-danger-700`}>{t("admin.common.blocked")}</span>
          ) : getAccountSetup(user).missingFields.length > 0 ? (
            <span className={`${STATUS_PILL} bg-warning-100 text-warning-800`}>
              {t("admin.common.incompleteProfile")}
            </span>
          ) : (
            <span className={`${STATUS_PILL} bg-success-100 text-success-800`}>{t("admin.common.active")}</span>
          )}
          {user.must_change_password && (
            <span className={`${STATUS_PILL} mt-1 flex w-fit bg-info-50 text-info-700`}>
              {t("admin.common.pendingPassword")}
            </span>
          )}
        </>
      ),
    },
    {
      id: "created",
      header: t("admin.users.columnCreated"),
      sortKey: "created_at",
      className: "hidden md:table-cell",
      cellClassName: "text-neutral-600 tabular-nums",
      cell: (user) => (user.created_at ? formatDateTime(user.created_at) : ""),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          icon={Users}
          title={t("admin.users.title")}
          subtitle={t("admin.users.subtitle")}
          count={total === null ? undefined : t("admin.users.count", { count: total })}
          className="min-w-0 flex-[1_1_420px]"
        />
        <Link to="/admin/users/new" className={BUTTON_PRIMARY}>
          <UserPlus className="h-[18px] w-[18px]" aria-hidden="true" />
          {t("admin.dashboard.newUser")}
        </Link>
      </div>

      <div className="space-y-4">
        <FilterBar
          search={q}
          onSearchChange={filter(setQ)}
          searchPlaceholder={t("admin.users.search")}
          activeFilters={activeFilters}
          onOpenFilters={() => setDrawerOpen(true)}
          filtersOpen={drawerOpen}
          drawerId={DRAWER_ID}
          onClear={clearFilters}
          canClear={hasActiveFilters}
        />
        <DataTableSortField id="admin-users-sort" columns={columns} sort={sortState} />
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <LoadErrorState />
      ) : users.length === 0 ? (
        hasActiveFilters ? (
          <EmptyCard
            icon={SearchX}
            title={t("admin.users.noResultsTitle")}
            text={t("admin.users.noResultsSubtitle")}
            action={{ label: t("filters.clear"), onClick: clearFilters }}
          />
        ) : (
          <EmptyCard
            icon={Users}
            title={t("admin.users.emptyTitle")}
            text={t("admin.users.emptySubtitle")}
            link={{ to: "/admin/users/new", label: t("admin.dashboard.newUser") }}
          />
        )
      ) : (
        <>
          <DataTable
            {...ADMIN_TABLE}
            label={t("admin.users.title")}
            rows={users}
            rowKey={(user) => user.id}
            rowHref={(user) => `/admin/users/${user.id}`}
            sort={sortState}
            columns={columns}
          />
          <Pagination total={total ?? 0} limit={ADMIN_PAGE_SIZE} offset={offset} onChange={(next) => setPage(next / ADMIN_PAGE_SIZE + 1)} />
        </>
      )}

      {drawerOpen && (
        <FilterDrawer id={DRAWER_ID} onClose={() => setDrawerOpen(false)} onClear={clearFilters} canClear={hasActiveFilters}>
          <FilterPills
            label={t("admin.users.columnRole")}
            options={[{ value: "", label: t("admin.users.allRoles") }, ...ROLES.map((code) => ({ value: code, label: roles[code] }))]}
            value={role}
            onChange={filter(setRole)}
          />
          <FilterPills
            label={t("admin.users.columnStatus")}
            options={[
              { value: "", label: t("admin.users.allStatuses") },
              { value: "false", label: t("admin.common.active") },
              { value: "true", label: t("admin.common.blocked") },
            ]}
            value={blocked}
            onChange={filter(setBlocked)}
          />
          <FilterField label={t("cities.label")} htmlFor="admin-users-city">
            <span className="relative block">
              <MapPin className="pointer-events-none absolute top-1/2 left-3.5 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500" aria-hidden="true" />
              <CitySelect
                id="admin-users-city"
                value={cityId}
                onChange={filter(setCityId)}
                emptyLabel={t("cities.all")}
                className={FILTER_SELECT_CLASS}
              />
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 h-[18px] w-[18px] -translate-y-1/2 text-neutral-600" aria-hidden="true" />
            </span>
          </FilterField>
        </FilterDrawer>
      )}
    </div>
  );
}

export default AdminUsersPage;
