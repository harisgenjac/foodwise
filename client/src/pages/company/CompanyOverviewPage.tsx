import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, Coins, FileText, Leaf, Store } from "lucide-react";
import api from "../../api/axios.js";
import { useAuth } from "../../context/AuthContext.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import StatCard from "../../components/dashboard/StatCard.js";
import UsageBar from "../../components/credits/UsageBar.js";
import DataTable, { type DataColumn } from "../../components/common/DataTable.js";
import CompanyDecisions from "../../components/company/CompanyDecisions.js";
import CompanyHero from "../../components/company/CompanyHero.js";
import BranchAvatar from "../../components/company/BranchAvatar.js";
import BranchStatusPill from "../../components/company/BranchStatusPill.js";
import { COMPANY_TABLE } from "../../components/company/companyTable.js";
import { CARD } from "../../components/form/cardFormStyles.js";
import { formatKm } from "../../components/dashboard/OfferCard.js";
import { formatDate } from "../../utils/format.js";
import { formatSavedFood } from "../../utils/savedFood.js";
import type { CompanyDashboard, CompanyDashboardBranch } from "../../types/index.js";

const NEW_BRANCH = "/company/branches/new";

// The headquarters' start page ("Pregled", design/company/company-overview.html): the dark green hero
// with today's date, the company, a greeting and "Nova poslovnica"; what waits for its decision; this
// month's four totals; and a row per branch. Credits follow the credit month, orders and food saved
// the business month, like the Credits page and the store dashboard.
function CompanyOverviewPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState<CompanyDashboard | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    () =>
      api
        .get("/company/dashboard")
        .then((response) => setDashboard(response.data))
        .catch((err) => console.error("Error loading the dashboard:", err))
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingSpinner />;
  if (!dashboard) return <LoadErrorState />;

  const { totals, branches } = dashboard;
  const weekdays = t("dashboard.weekdays", { returnObjects: true }) as string[];
  const now = new Date();
  const today = t("company.overview.date", { weekday: weekdays[now.getDay()], date: formatDate(now) });
  const savedUnits = formatSavedFood(totals.saved, t("dashboard.piecesShort"), i18n.language);
  const branchLink = (branch: CompanyDashboardBranch) => (
    <Link
      to={`/company/branches/${branch.id}`}
      className="inline-flex min-h-11 items-center gap-2.5 rounded-sm font-bold text-neutral-900 hover:text-brand-800 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
    >
      <BranchAvatar id={branch.id} name={branch.name} className="h-8 w-8 rounded-xl text-xs" />
      {branch.name}
    </Link>
  );
  // Phone cards: the branch and its city, the status pill, the plan, the credit usage, the active
  // offers and the pending orders.
  const columns: DataColumn<CompanyDashboardBranch>[] = [
    {
      id: "branch",
      header: t("company.overview.columnBranch"),
      card: "title",
      cell: branchLink,
      cardCell: (branch) => (
        <>
          {branchLink(branch)}
          {branch.city && <p className="text-xs text-neutral-600">{branch.city}</p>}
        </>
      ),
    },
    {
      id: "city",
      header: t("company.overview.columnCity"),
      className: "hidden md:table-cell",
      cellClassName: "text-neutral-700",
      card: "none",
      cell: (branch) => branch.city ?? "—",
    },
    {
      id: "status",
      header: t("company.overview.columnStatus"),
      card: "status",
      cell: (branch) => <BranchStatusPill status={branch.status} />,
    },
    {
      id: "plan",
      header: t("company.overview.columnPlan"),
      className: "hidden md:table-cell",
      cellClassName: "text-neutral-700",
      cell: (branch) => branch.plan_name ?? t("company.credits.noPlan"),
    },
    {
      id: "credits",
      header: t("company.overview.columnCredits"),
      cellClassName: "min-w-44",
      cardStacked: true,
      cell: (branch) => (
        <UsageBar used={branch.used} total={branch.total} label={t("company.credits.branchUsage", { branch: branch.name })} />
      ),
    },
    {
      id: "offers",
      header: t("company.overview.columnOffers"),
      className: "hidden lg:table-cell text-center",
      cellClassName: "tabular-nums font-semibold",
      cell: (branch) => branch.active_products,
    },
    {
      id: "pending",
      header: t("company.overview.columnPending"),
      className: "hidden lg:table-cell text-center",
      cellClassName: "tabular-nums font-semibold",
      cell: (branch) => branch.pending_orders,
    },
    {
      id: "pickedUp",
      header: t("company.overview.columnPickedUp"),
      className: "hidden lg:table-cell text-center",
      cellClassName: "tabular-nums font-semibold",
      card: "none",
      cell: (branch) => branch.completed_this_month,
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1136px] flex-col gap-6 pb-16 font-jakarta text-neutral-900">
      <CompanyHero
        testId="company-hero"
        avatar={
          <BranchAvatar
            id={dashboard.company.id}
            name={dashboard.company.name}
            logoUrl={user?.logo_url ?? null}
            className="h-[72px] w-[72px] rounded-[18px] text-[26px]"
          />
        }
        eyebrow={<p className="text-[13px] font-bold tracking-[0.04em] text-brand-200 uppercase">{today}</p>}
        title={dashboard.company.name}
        subtitle={
          user?.first_name
            ? `${t("company.overview.greeting", { name: user.first_name })}. ${t("company.overview.subtitle")}`
            : t("company.overview.subtitle")
        }
        aside={
          <Link
            to={NEW_BRANCH}
            className="inline-flex h-[52px] items-center gap-2 rounded-full bg-lime px-[22px] text-[15px] font-extrabold text-brand-900 hover:bg-lime/90 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-lime"
          >
            <Store className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            {t("company.branches.newBranch")}
          </Link>
        }
      />

      {branches.length === 0 ? (
        <EmptyCard
          icon={Store}
          title={t("company.overview.noBranchesTitle")}
          text={t("company.overview.noBranchesSubtitle")}
          link={{ to: NEW_BRANCH, label: t("company.branches.newBranch") }}
        />
      ) : (
        <>
          <CompanyDecisions dashboard={dashboard} onChanged={load} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              variant="kpi"
              icon={Store}
              label={t("company.overview.statBranches")}
              value={t("company.overview.branchesValue", { active: totals.branches.active, all: totals.branches.all })}
              tone="success"
            >
              <p className="text-[13px] text-neutral-600">
                {totals.branches.deactivated > 0
                  ? t("company.overview.deactivated", { count: totals.branches.deactivated })
                  : totals.branches.active === totals.branches.all
                    ? t("company.overview.allActive")
                    : null}
              </p>
            </StatCard>
            <StatCard
              variant="kpi"
              icon={Coins}
              label={t("company.overview.statCredits")}
              value={t("company.overview.creditsValue", totals.credits)}
              tone="success"
            >
              <UsageBar used={totals.credits.used} total={totals.credits.total} label={t("company.overview.creditsUsage")} />
            </StatCard>
            <StatCard variant="kpi" icon={FileText} label={t("company.overview.statOrders")} value={totals.orders.total} tone="accent">
              <p className="text-[13px] text-neutral-600">
                {t("company.overview.ordersDetail", { pickedUp: totals.orders.picked_up, pending: totals.orders.pending })}
              </p>
            </StatCard>
            <StatCard
              variant="kpi"
              icon={Leaf}
              label={t("company.overview.statSaved")}
              value={formatKm(totals.saved.value, i18n.language)}
              units={savedUnits}
              tone="success"
            />
          </div>

          <section className={`${CARD} overflow-hidden`} aria-labelledby="company-branches">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-[22px]">
              <h2 id="company-branches" className="flex items-center gap-2.5 text-xl font-extrabold">
                <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-brand-50 text-brand-800">
                  <Store className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                </span>
                {t("company.overview.branchesTitle")}
              </h2>
              <Link
                to="/company/branches"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm font-bold text-brand-800 hover:text-brand-900 hover:underline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
              >
                {t("company.overview.viewBranches")}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <DataTable
              embedded
              {...COMPANY_TABLE}
              className="px-4 pb-4 md:px-0 md:pb-0"
              label={t("company.overview.branchesTitle")}
              rows={branches}
              rowKey={(branch) => branch.id}
              rowTestId={(branch) => `dashboard-branch-${branch.id}`}
              columns={columns}
            />
          </section>
        </>
      )}
    </div>
  );
}

export default CompanyOverviewPage;
