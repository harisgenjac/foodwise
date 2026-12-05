import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { Check, CreditCard, History, Hourglass, Inbox, Store, Coins } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import PageHeader from "../../components/common/PageHeader.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import LoadMore from "../../components/LoadMore.js";
import UsageBar from "../../components/credits/UsageBar.js";
import AutoRenewSwitch from "../../components/credits/AutoRenewSwitch.js";
import AutoRenewTooltip from "../../components/credits/AutoRenewTooltip.js";
import RequestStatusPill from "../../components/credits/RequestStatusPill.js";
import CreditsHeroCard from "../../components/creditsPage/CreditsHeroCard.js";
import BranchCreditActions from "../../components/company/BranchCreditActions.js";
import BranchAvatar from "../../components/company/BranchAvatar.js";
import BranchStatusPill from "../../components/company/BranchStatusPill.js";
import DecisionButtons from "../../components/company/DecisionButtons.js";
import { COMPANY_TABLE } from "../../components/company/companyTable.js";
import { CARD } from "../../components/form/cardFormStyles.js";
import DataTable, { type DataColumn } from "../../components/common/DataTable.js";
import BranchRequestDecisionModal from "../../components/company/BranchRequestDecisionModal.js";
import { usePagedLimit } from "../../hooks/usePagedLimit.js";
import { LIST_PAGE_SIZE } from "../../utils/pagination.js";
import { formatDateTime } from "../../utils/admin.js";
import { formatPeriod } from "../../utils/reportPeriods.js";
import { describeCreditRequest, formatCreditMonth } from "../../utils/credits.js";
import { formatPriceNumber } from "../../utils/format.js";
import type { CompanyCredits, CreditRequest } from "../../types/index.js";

const SECTION_TITLE = "flex items-center gap-2.5 text-xl font-extrabold text-neutral-900";
const SECTION_ICON = "flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand-800";

// "Krediti i pretplate" (design/company/company-credits.html): the headquarters asks and pays for its
// branches' credits. The dark hero with this month's credits of every branch, one row per branch
// (plan, usage, next month's plan, auto-renew and the two actions, an open request under the name
// with "Povuci"), the top-ups the branches asked for and the request history across branches.
function CompanyCreditsPage() {
  const { t } = useTranslation();
  const [overview, setOverview] = useState<CompanyCredits | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [branchRequests, setBranchRequests] = useState<CreditRequest[]>([]);
  const [history, setHistory] = useState<CreditRequest[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyFetching, setHistoryFetching] = useState(false);
  const { limit: historyLimit, loadMore: loadMoreHistory } = usePagedLimit(LIST_PAGE_SIZE);
  const [decision, setDecision] = useState<{ request: CreditRequest; action: "approve" | "reject" } | null>(null);
  const [busy, setBusy] = useState(false);
  const monthNames = t("dashboard.months", { returnObjects: true }) as string[];
  const requestTypes = t("credits.requestTypes", { returnObjects: true }) as Record<string, string>;

  const loadOverview = useCallback(async () => {
    try {
      const [credits, waiting] = await Promise.all([api.get("/company/credits"), api.get("/company/credits/branch-requests")]);
      setOverview(credits.data);
      setBranchRequests(waiting.data.requests);
      setError(false);
    } catch (err) {
      console.error("Error loading company credits:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryFetching(true);
    try {
      const response = await api.get("/company/credits/requests", { params: { limit: historyLimit } });
      setHistory(response.data.requests);
      setHistoryTotal(response.data.total);
    } catch (err) {
      console.error("Error loading credit requests:", err);
    } finally {
      setHistoryFetching(false);
    }
  }, [historyLimit]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const reload = async () => {
    await Promise.all([loadOverview(), loadHistory()]);
  };

  // One action at a time; the server's message (or refusal) is a toast, then a reload.
  const run = async (request: () => Promise<{ data: { message: string } }>) => {
    if (busy) return;
    setBusy(true);
    try {
      const response = await request();
      toast.success(response.data.message);
      await reload();
    } catch (err) {
      toast.error(apiErrorMessage(err) || t("company.credits.actionError"));
    } finally {
      setBusy(false);
    }
  };

  type Branch = CompanyCredits["branches"][number];

  const toggleAutoRenew = (branch: Branch) =>
    run(() => api.patch(`/company/branches/${branch.id}/credits/auto-renew`, { auto_renew: !branch.auto_renew }));

  const withdraw = (request: CreditRequest) =>
    run(() => api.delete(`/company/branches/${request.user_id}/credits/requests/${request.id}`));

  const header = <PageHeader icon={CreditCard} title={t("company.credits.title")} subtitle={t("company.credits.subtitle")} className="" />;

  if (loading || error || !overview) {
    return (
      <div className="mx-auto flex w-full max-w-[1136px] flex-col gap-6 pb-16 font-jakarta">
        {header}
        {loading ? <LoadingSpinner /> : <LoadErrorState />}
      </div>
    );
  }

  const { totals } = overview;
  const requestText = (request: CreditRequest) =>
    `${requestTypes[request.request_type]} ${describeCreditRequest(request, t)} · ${formatCreditMonth(request.period_month, monthNames)}`;
  // A branch's open requests under its name: the status pill, what and for which month, and "Povuci"
  // while it waits for the admin.
  const openRequests = (branch: Branch) =>
    branch.open_requests.length > 0 && (
      <ul className="mt-2 flex flex-col gap-2">
        {branch.open_requests.map((request) => (
          <li key={request.id} data-testid={`open-request-${request.id}`} className="flex flex-col items-start gap-1 text-xs text-neutral-600">
            <RequestStatusPill status={request.status} />
            <span>{requestText(request)}</span>
            {request.status === "PENDING" && (
              <button
                type="button"
                onClick={() => withdraw(request)}
                disabled={busy}
                className="relative cursor-pointer rounded-sm text-xs font-bold text-danger-700 after:absolute after:-inset-2.5 after:content-[''] hover:underline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300 disabled:opacity-60"
              >
                {t("credits.profile.withdraw")}
              </button>
            )}
          </li>
        ))}
      </ul>
    );
  const branchLink = (branch: Branch) => (
    <span className="flex flex-wrap items-center gap-2">
      <Link
        to={`/company/branches/${branch.id}`}
        className="inline-flex items-center gap-2.5 rounded-sm font-bold text-neutral-900 hover:text-brand-800 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
      >
        <BranchAvatar id={branch.id} name={branch.business_name} className="h-8 w-8 rounded-xl text-xs" />
        {branch.business_name}
      </Link>
    </span>
  );
  const statusPill = (branch: Branch) => branch.status !== "active" && <BranchStatusPill status={branch.status} />;
  const actions = (branch: Branch, card: boolean) => (
    <BranchCreditActions
      card={card}
      branch={{
        id: branch.id,
        name: branch.business_name,
        deactivated: branch.status === "deactivated",
        hasSubscription: branch.has_subscription,
        hasNextSubscription: branch.next_plan_name !== null,
        openRequests: branch.open_requests,
      }}
      periodStart={overview.periodStart}
      periodEnd={overview.periodEnd}
      onChanged={reload}
    />
  );
  const noPlan = <span className="text-neutral-600">{t("company.credits.noPlan")}</span>;
  // Phone cards: the branch, its status when it is not active, the open requests, the plan, the
  // usage, next month's plan, auto-renew, with Choose plan and Add credits at the bottom.
  const columns: DataColumn<Branch>[] = [
    {
      id: "branch",
      header: t("company.credits.columnBranch"),
      card: "title",
      cell: (branch) => (
        <>
          <span className="flex flex-wrap items-center gap-2">
            {branchLink(branch)}
            {statusPill(branch)}
          </span>
          {openRequests(branch)}
        </>
      ),
      cardCell: (branch) => (
        <>
          {branchLink(branch)}
          {openRequests(branch)}
        </>
      ),
    },
    { id: "status", header: "", cardOnly: true, card: "status", cell: statusPill },
    {
      id: "plan",
      header: t("company.credits.columnPlan"),
      cell: (branch) => (branch.has_subscription ? <span className="text-neutral-800">{branch.plan_name}</span> : noPlan),
    },
    {
      id: "usage",
      header: t("company.credits.columnUsage"),
      cellClassName: "min-w-44",
      cardStacked: true,
      cell: (branch) => (
        <UsageBar used={branch.used} total={branch.total} label={t("company.credits.branchUsage", { branch: branch.business_name })} />
      ),
    },
    {
      id: "next",
      header: t("company.credits.columnNextMonth"),
      cellClassName: "text-neutral-700",
      cell: (branch) => branch.next_plan_name ?? noPlan,
    },
    {
      id: "autoRenew",
      header: t("company.credits.columnAutoRenew"),
      headerExtra: <AutoRenewTooltip />,
      cell: (branch) => (
        <AutoRenewSwitch
          checked={Boolean(branch.auto_renew)}
          onChange={() => toggleAutoRenew(branch)}
          disabled={busy || !branch.has_subscription || branch.status === "deactivated"}
          label={t("company.credits.autoRenewFor", { branch: branch.business_name })}
          hideLabel
          hideTooltip
        />
      ),
    },
    {
      id: "actions",
      header: t("company.credits.columnActions"),
      srOnlyHeader: true,
      card: "actions",
      cell: (branch) => actions(branch, false),
      cardCell: (branch) => actions(branch, true),
    },
  ];

  const month = formatCreditMonth(overview.periodStart, monthNames);

  return (
    <div className="mx-auto flex w-full max-w-[1136px] flex-col gap-6 pb-16 font-jakarta text-neutral-900">
      {header}

      <CreditsHeroCard
        headingId="company-credits-month"
        heading={t("company.credits.heroTitle", { month: month.charAt(0).toUpperCase() + month.slice(1) })}
        available={totals.available}
        total={totals.total}
        used={totals.used}
        pills={[
          { key: "used", icon: Coins, text: t("credits.page.usedPill", { count: totals.used }) },
          { key: "withPlan", icon: Store, text: t("company.credits.withPlanPill", { withPlan: totals.withPlan, total: totals.branches }) },
          { key: "period", icon: Hourglass, text: t("company.credits.periodPill", { period: formatPeriod(overview.periodStart, overview.periodEnd) }) },
        ]}
      />

      <section className={`${CARD} overflow-hidden`} aria-labelledby="company-credits-branches">
        <div className="px-5 pt-5 pb-4 sm:px-[22px]">
          <h2 id="company-credits-branches" className="text-xl font-extrabold">
            {t("company.credits.branchesTitle")}
          </h2>
          <p className="mt-1 text-sm text-neutral-600">{t("company.credits.branchesSubtitle")}</p>
        </div>
        {overview.branches.length === 0 ? (
          <div className="px-5 pb-5 sm:px-[22px]">
            <EmptyCard variant="inline" icon={Store} title={t("company.credits.noBranches")} />
          </div>
        ) : (
          <DataTable
            embedded
            {...COMPANY_TABLE}
            className="px-4 pb-4 md:px-0 md:pb-0"
            label={t("company.credits.branchesTitle")}
            rows={overview.branches}
            rowKey={(branch) => branch.id}
            rowClassName="align-middle"
            rowTestId={(branch) => `branch-credits-${branch.id}`}
            columns={columns}
          />
        )}
      </section>

      <section className={`${CARD} p-5 sm:p-[22px]`} aria-labelledby="company-branch-requests">
        <h2 id="company-branch-requests" className={SECTION_TITLE}>
          <span className={SECTION_ICON}>
            <Inbox className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          {t("company.credits.branchRequestsTitle")}
        </h2>
        <p className="mt-3 text-sm text-neutral-600">{t("company.credits.branchRequestsSubtitle")}</p>
        <div className="mt-4">
          {branchRequests.length === 0 ? (
            <EmptyCard
              variant="inline"
              testId="branch-requests-empty"
              icon={Check}
              title={t("company.credits.noBranchRequestsTitle")}
              text={t("company.credits.noBranchRequestsText")}
            />
          ) : (
            <ul className="divide-y divide-neutral-100 border-t border-neutral-100">
              {branchRequests.map((request) => (
                <li
                  key={request.id}
                  data-testid={`branch-request-${request.id}`}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="text-sm">
                    <p className="font-bold text-neutral-900">{request.branch_name}</p>
                    <p className="text-neutral-600">
                      {describeCreditRequest(request, t)} · {t("credits.profile.price", { price: formatPriceNumber(request.price) })} ·{" "}
                      {formatDateTime(request.created_at)}
                    </p>
                  </div>
                  <DecisionButtons
                    onApprove={() => setDecision({ request, action: "approve" })}
                    onReject={() => setDecision({ request, action: "reject" })}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className={`${CARD} p-5 sm:p-[22px]`} aria-labelledby="company-credit-history">
        <h2 id="company-credit-history" className={SECTION_TITLE}>
          <span className={SECTION_ICON}>
            <History className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          {t("company.credits.historyTitle")}
        </h2>
        {history.length === 0 ? (
          <div className="mt-4">
            <EmptyCard variant="inline" icon={History} title={t("company.credits.noHistory")} />
          </div>
        ) : (
          <>
            <ul className="mt-4 divide-y divide-neutral-100 border-t border-neutral-100 text-sm">
              {history.map((request) => (
                <li key={request.id} data-testid={`history-${request.id}`} className="flex items-center justify-between gap-3 py-3.5">
                  <div className="min-w-0">
                    <p className="text-neutral-800">
                      <span className="font-bold text-neutral-900">{request.branch_name}</span> · {requestText(request)}
                    </p>
                    <p className="text-xs text-neutral-600">{formatDateTime(request.created_at)}</p>
                    {request.company_note && (
                      <p className="mt-0.5 text-xs text-neutral-700">{t("credits.profile.companyNote", { note: request.company_note })}</p>
                    )}
                  </div>
                  <RequestStatusPill status={request.status} />
                </li>
              ))}
            </ul>
            <div className="mt-4">
              <LoadMore pill shown={history.length} total={historyTotal} fetching={historyFetching} onLoadMore={loadMoreHistory} />
            </div>
          </>
        )}
      </section>

      {decision && (
        <BranchRequestDecisionModal
          request={decision.request}
          action={decision.action}
          onClose={() => setDecision(null)}
          onDone={reload}
        />
      )}
    </div>
  );
}

export default CompanyCreditsPage;
