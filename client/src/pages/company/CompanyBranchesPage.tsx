import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, ChevronDown, Mail, MapPin, Plus, SearchX, Store } from "lucide-react";
import PageHeader from "../../components/common/PageHeader.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import FilterBar, { type ActiveFilter } from "../../components/filters/FilterBar.js";
import FilterDrawer, { FilterField, FilterPills } from "../../components/filters/FilterDrawer.js";
import { FILTER_SELECT_CLASS } from "../../components/filters/SortField.js";
import CitySelect from "../../components/form/CitySelect.js";
import { CARD } from "../../components/form/cardFormStyles.js";
import BranchAvatar from "../../components/company/BranchAvatar.js";
import BranchStatusPill from "../../components/company/BranchStatusPill.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import LoadMore from "../../components/LoadMore.js";
import { useCities } from "../../hooks/useCities.js";
import { useFetch } from "../../hooks/useFetch.js";
import { usePagedLimit } from "../../hooks/usePagedLimit.js";
import { CARD_PAGE_SIZE } from "../../utils/pagination.js";
import { BRANCH_STATUSES } from "../../utils/branches.js";
import type { Branch, BranchStatus } from "../../types/index.js";

const NEW_BRANCH = "/company/branches/new";
const DRAWER_ID = "company-branches-filters";

// "Poslovnice" (design/company/company-branches.html): the headquarters' branches. The header with the
// count and "Nova poslovnica", the FilterBar (name search, "Filteri" opening the drawer with the city
// and the status, "Očisti", the active filter chips), the branch cards (avatar, name, status, address
// and login email, a grey box with the plan, active offers, pending orders and credits, "Otvori"),
// and "Prikaži još" by 12. Every filter applies as it changes.
function CompanyBranchesPage() {
  const { t } = useTranslation();
  const { cities } = useCities();
  const [q, setQ] = useState("");
  const [cityId, setCityId] = useState("");
  const [status, setStatus] = useState<BranchStatus | "">("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const filters = { q, city_id: cityId, status };
  const { limit, loadMore } = usePagedLimit(CARD_PAGE_SIZE, JSON.stringify(filters));
  const { data: branches, total, loading, fetching, error } = useFetch<Branch>("/company/branches", "branches", {
    ...filters,
    limit,
  });

  const clearFilters = () => {
    setQ("");
    setCityId("");
    setStatus("");
  };

  const activeFilters: ActiveFilter[] = [];
  if (cityId) {
    activeFilters.push({
      key: "city",
      label: cities.find((city) => String(city.id) === cityId)?.name ?? "",
      removeLabel: t("listFilters.remove", { filter: t("listFilters.city") }),
      onRemove: () => setCityId(""),
    });
  }
  if (status) {
    activeFilters.push({
      key: "status",
      label: t(`company.branchStatus.${status}`),
      removeLabel: t("listFilters.remove", { filter: t("company.branches.statusFilter") }),
      onRemove: () => setStatus(""),
    });
  }
  const canClear = q.trim() !== "" || activeFilters.length > 0;

  return (
    <div className="mx-auto flex w-full max-w-[1136px] flex-col gap-6 pb-16 font-jakarta text-neutral-900">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          icon={Store}
          title={t("company.branches.title")}
          className="min-w-0 flex-[1_1_420px]"
          subtitle={
            <>
              <p>{t("company.branches.subtitle")}</p>
              {total !== null && (
                <span
                  data-testid="branches-count"
                  className="mt-2 inline-flex h-[26px] items-center rounded-full bg-brand-100 px-2.5 text-xs font-extrabold text-brand-800"
                >
                  {t("company.branches.count", { count: total })}
                </span>
              )}
            </>
          }
        />
        <Link
          to={NEW_BRANCH}
          className="inline-flex h-12 items-center gap-2 whitespace-nowrap rounded-full bg-brand-800 px-5 text-[15px] font-extrabold text-white hover:bg-brand-900 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
        >
          <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
          {t("company.branches.newBranch")}
        </Link>
      </div>

      <FilterBar
        search={q}
        onSearchChange={setQ}
        searchPlaceholder={t("company.branches.search")}
        activeFilters={activeFilters}
        onOpenFilters={() => setDrawerOpen(true)}
        filtersOpen={drawerOpen}
        drawerId={DRAWER_ID}
        onClear={clearFilters}
        canClear={canClear}
      />

      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <LoadErrorState />
      ) : branches.length === 0 ? (
        canClear ? (
          <EmptyCard
            testId="branches-empty"
            icon={SearchX}
            title={t("company.branches.noResultsTitle")}
            text={t("company.branches.noResultsSubtitle")}
            action={{ label: t("filters.clear"), onClick: clearFilters }}
          />
        ) : (
          <EmptyCard
            testId="branches-empty"
            icon={Store}
            title={t("company.branches.emptyTitle")}
            text={t("company.branches.emptySubtitle")}
            link={{ to: NEW_BRANCH, label: t("company.branches.newBranch") }}
          />
        )
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {branches.map((branch) => (
              <article key={branch.id} data-testid={`branch-card-${branch.id}`} className={`${CARD} flex flex-col gap-3.5 p-5`}>
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <BranchAvatar id={branch.id} name={branch.business_name} className="h-11 w-11 rounded-xl text-[15px]" />
                    <h2 className="text-lg font-extrabold break-words">{branch.business_name}</h2>
                  </div>
                  <BranchStatusPill status={branch.status} />
                </div>
                <div className="flex flex-col gap-1.5 text-sm text-neutral-700">
                  <p className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 shrink-0 text-neutral-600" aria-hidden="true" />
                    <span className="truncate">
                      <span className="sr-only">{t("user.address")}: </span>
                      {[branch.address, branch.city].filter(Boolean).join(", ") || "—"}
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Mail className="h-4 w-4 shrink-0 text-neutral-600" aria-hidden="true" />
                    <span className="truncate">
                      <span className="sr-only">{t("company.branchDetails.login")}: </span>
                      {branch.email}
                    </span>
                  </p>
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 rounded-[14px] bg-[#FAFAF7] px-3.5 py-3 text-sm">
                  <dt className="text-neutral-600">{t("company.overview.columnPlan")}</dt>
                  <dd className="text-right font-bold">{branch.plan_name ?? t("company.credits.noPlan")}</dd>
                  <dt className="text-neutral-600">{t("company.overview.columnOffers")}</dt>
                  <dd className="text-right font-bold tabular-nums">{branch.active_products}</dd>
                  <dt className="text-neutral-600">{t("company.overview.columnPending")}</dt>
                  <dd className="text-right font-bold tabular-nums">{branch.pending_orders}</dd>
                  <dt className="text-neutral-600">{t("company.overview.columnCredits")}</dt>
                  <dd className="text-right font-bold tabular-nums">
                    {t("credits.usage.usedOfTotal", { used: branch.credits_used, total: branch.credits_total })}
                  </dd>
                </dl>
                <Link
                  to={`/company/branches/${branch.id}`}
                  aria-label={t("company.branches.openBranch", { name: branch.business_name })}
                  className="mt-auto inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-brand-50 px-4 text-sm font-bold text-brand-800 hover:bg-brand-100 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
                >
                  {t("company.branches.open")}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
          <LoadMore pill shown={branches.length} total={total ?? branches.length} fetching={fetching} onLoadMore={loadMore} />
        </>
      )}

      {drawerOpen && (
        <FilterDrawer id={DRAWER_ID} onClose={() => setDrawerOpen(false)} onClear={clearFilters} canClear={canClear}>
          <FilterField label={t("listFilters.city")} htmlFor="branches-filter-city">
            <span className="relative block">
              <MapPin className="pointer-events-none absolute top-1/2 left-3.5 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500" aria-hidden="true" />
              <CitySelect
                id="branches-filter-city"
                value={cityId}
                onChange={setCityId}
                emptyLabel={t("listFilters.allCities")}
                className={FILTER_SELECT_CLASS}
              />
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 h-[18px] w-[18px] -translate-y-1/2 text-neutral-600" aria-hidden="true" />
            </span>
          </FilterField>
          <FilterPills
            label={t("company.branches.statusFilter")}
            options={[
              { value: "" as const, label: t("company.branches.allStatuses") },
              ...BRANCH_STATUSES.map((value) => ({ value, label: t(`company.branchStatus.${value}`) })),
            ]}
            value={status}
            onChange={setStatus}
          />
        </FilterDrawer>
      )}
    </div>
  );
}

export default CompanyBranchesPage;
