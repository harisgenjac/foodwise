import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { Coins } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import UsageBar from "../credits/UsageBar.js";
import AutoRenewSwitch from "../credits/AutoRenewSwitch.js";
import RequestStatusPill from "../credits/RequestStatusPill.js";
import { ProfileSection } from "../businessProfile/ui.js";
import BranchCreditActions from "./BranchCreditActions.js";
import { formatDotDate } from "../../utils/expiry.js";
import { describeCreditRequest, formatCreditMonth } from "../../utils/credits.js";
import type { CreditRequest, CreditSummary } from "../../types/index.js";

interface BranchCreditsCardProps {
  branchId: number;
  branchName: string;
  deactivated: boolean;
}

// "Krediti i paket" on the headquarters' branch page (design/company/company-branch-details*.html):
// a collapsible card, closed at first, with this month's plan, balance and period in its subtitle.
// Open, it shows the same two actions as the credits page, the plan, the balance and next month's
// plan, the usage bar, auto-renew and the open requests (with Povuci).
function BranchCreditsCard({ branchId, branchName, deactivated }: BranchCreditsCardProps) {
  const { t } = useTranslation();
  const [credits, setCredits] = useState<CreditSummary | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const monthNames = t("dashboard.months", { returnObjects: true }) as string[];
  const requestTypes = t("credits.requestTypes", { returnObjects: true }) as Record<string, string>;

  const load = useCallback(async () => {
    try {
      const response = await api.get(`/company/branches/${branchId}/credits`, { params: { limit: 1 } });
      setCredits(response.data.credits);
    } catch (err) {
      console.error("Error loading branch credits:", err);
    }
  }, [branchId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!credits) return null;

  const run = async (request: () => Promise<{ data: { message: string } }>) => {
    if (busy) return;
    setBusy(true);
    try {
      const response = await request();
      toast.success(response.data.message);
      await load();
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("company.credits.actionError"));
    } finally {
      setBusy(false);
    }
  };

  const subscription = credits.subscription;
  const planName = subscription?.plan_name ?? t("company.credits.noPlan");
  const withdraw = (request: CreditRequest) =>
    run(() => api.delete(`/company/branches/${branchId}/credits/requests/${request.id}`));
  const summary = t("company.branchDetails.creditsSummary", {
    plan: planName,
    available: credits.available,
    total: credits.total,
    from: formatDotDate(credits.periodStart),
    to: formatDotDate(credits.periodEnd),
  });
  const box = "rounded-[14px] bg-[#FAFAF7] px-4 py-3";

  return (
    <ProfileSection
      id="branch-credits"
      icon={Coins}
      title={t("company.branchDetails.creditsTitle")}
      description={summary}
      open={open}
      onToggle={() => setOpen((current) => !current)}
    >
      <div className="flex flex-col gap-4">
        <div className="flex justify-end">
          <BranchCreditActions
            branch={{
              id: branchId,
              name: branchName,
              deactivated,
              hasSubscription: credits.hasActiveSubscription,
              hasNextSubscription: credits.nextSubscription !== null,
              openRequests: credits.pendingRequests,
            }}
            periodStart={credits.periodStart}
            periodEnd={credits.periodEnd}
            onChanged={load}
          />
        </div>

        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className={box}>
            <dt className="text-xs font-medium text-neutral-600">{t("credits.profile.currentPlan")}</dt>
            <dd className="mt-0.5 text-[17px] font-extrabold">{planName}</dd>
          </div>
          <div className={box}>
            <dt className="text-xs font-medium text-neutral-600">{t("credits.profile.balance")}</dt>
            <dd className="mt-0.5 text-[17px] font-extrabold">
              {t("credits.profile.balanceValue", { available: credits.available, total: credits.total })}
            </dd>
          </div>
          <div className={box}>
            <dt className="text-xs font-medium text-neutral-600">{t("company.credits.columnNextMonth")}</dt>
            <dd className="mt-0.5 text-[17px] font-extrabold">
              {credits.nextSubscription?.plan_name ?? t("company.credits.noPlan")}
            </dd>
          </div>
        </dl>
        <UsageBar used={credits.used} total={credits.total} label={t("company.credits.branchUsage", { branch: branchName })} />
        {subscription && (
          <AutoRenewSwitch
            checked={subscription.auto_renew}
            disabled={busy || deactivated}
            onChange={() =>
              run(() =>
                api.patch(`/company/branches/${branchId}/credits/auto-renew`, { auto_renew: !subscription.auto_renew }),
              )
            }
          />
        )}
        {credits.pendingRequests.length > 0 && (
          <ul className="flex flex-col gap-2 text-sm">
            {credits.pendingRequests.map((request) => (
              <li
                key={request.id}
                data-testid={`branch-request-${request.id}`}
                className="flex flex-wrap items-center gap-2 rounded-[14px] bg-warning-50 px-3.5 py-2.5 text-neutral-800"
              >
                <RequestStatusPill status={request.status} />
                <span>
                  {requestTypes[request.request_type]} · {describeCreditRequest(request, t)} ·{" "}
                  {formatCreditMonth(request.period_month, monthNames)}
                </span>
                {request.status === "PENDING" && (
                  <button
                    type="button"
                    onClick={() => withdraw(request)}
                    disabled={busy}
                    className="ml-auto inline-flex min-h-11 cursor-pointer items-center rounded-full px-3 text-sm font-bold text-warning-800 hover:bg-warning-100 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300 disabled:opacity-60"
                  >
                    {t("credits.profile.withdraw")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </ProfileSection>
  );
}

export default BranchCreditsCard;
