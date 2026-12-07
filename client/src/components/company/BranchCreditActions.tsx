import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CreditCard, Plus } from "lucide-react";
import api from "../../api/axios.js";
import Modal, { ModalBody, ModalHeader } from "../product/Modal.js";
import SubscribeModal from "../credits/SubscribeModal.js";
import TopupModal from "../credits/TopupModal.js";
import { creditMonthStarted, formatCreditMonth, nextCreditMonth } from "../../utils/credits.js";
import type { CreditRequest, Plan, TopupPackage } from "../../types/index.js";
import { formatPriceNumber } from "../../utils/format.js";

// What the actions need to know about a branch's credits this month.
interface BranchCreditState {
  id: number;
  name: string;
  deactivated: boolean;
  hasSubscription: boolean;
  hasNextSubscription: boolean;
  openRequests: CreditRequest[];
}

interface BranchCreditActionsProps {
  branch: BranchCreditState;
  // The current credit month (YYYY-MM-01) and its last day.
  periodStart: string;
  periodEnd: string;
  onChanged: () => void;
  // In a phone card: full-width 44 px buttons, one under the other.
  card?: boolean;
  // Only one of the two actions (the dashboard asks for one decision at a time).
  only?: "plan" | "topup";
}

const optionButton =
  "flex cursor-pointer flex-col items-start rounded-xl border border-neutral-200 p-4 text-left transition-colors hover:border-brand-300 hover:bg-brand-50/50";

// The headquarters' two actions for a branch, with the same dialogs and explanation a store gets
// for itself (the branch named in the title): "Choose plan" (this month while there is none,
// otherwise next month's) and "Add credits" (only with this month's plan). Each action first
// lists the plans or packages, then opens the explanation dialog that sends the request.
function BranchCreditActions({
  branch,
  periodStart,
  periodEnd,
  onChanged,
  card = false,
  only,
}: BranchCreditActionsProps) {
  const { t } = useTranslation();
  const [picker, setPicker] = useState<"plan" | "topup" | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [packages, setPackages] = useState<TopupPackage[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [selectedTopup, setSelectedTopup] = useState<TopupPackage | null>(null);
  const monthNames = t("dashboard.months", { returnObjects: true }) as string[];

  // The plans and packages are loaded when a list opens.
  useEffect(() => {
    if (!picker) return;
    const url = picker === "plan" ? "/company/credits/plans" : "/company/credits/topup-packages";
    api
      .get(url)
      .then((response) => (picker === "plan" ? setPlans(response.data.plans) : setPackages(response.data.packages)))
      .catch((err) => console.error("Error loading plans:", err));
  }, [picker]);

  const period = branch.hasSubscription ? "next" : "current";
  const month = period === "current" ? periodStart : nextCreditMonth(periodStart);
  const planWaiting = branch.openRequests.some(
    (request) => request.request_type === "SUBSCRIPTION" && request.period_month === month,
  );
  const topupWaiting = branch.openRequests.some((request) => request.request_type === "TOPUP");
  const canChoosePlan = !branch.deactivated && !planWaiting && !(period === "next" && branch.hasNextSubscription);
  const canTopup = !branch.deactivated && branch.hasSubscription && !topupWaiting;
  const endpoint = `/company/branches/${branch.id}/credits/requests`;
  // The redesigned pills (design/company/company-credits.html): a soft one and an outlined one, 44 px.
  const button = `inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-bold transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300 disabled:cursor-not-allowed disabled:opacity-50 ${
    card ? "w-full" : ""
  }`;

  const sent = () => {
    setSelectedPlan(null);
    setSelectedTopup(null);
    onChanged();
  };

  return (
    <>
      <div className={card ? "flex flex-col gap-2" : "flex flex-wrap justify-end gap-2"}>
        {only !== "topup" && (
          <button
            type="button"
            onClick={() => setPicker("plan")}
            disabled={!canChoosePlan}
            title={planWaiting ? t("company.credits.planWaiting") : undefined}
            className={`${button} bg-brand-50 text-brand-800 hover:bg-brand-100 disabled:hover:bg-brand-50`}
          >
            <CreditCard className="h-4 w-4" aria-hidden="true" />
            {t("company.credits.choosePlan")}
          </button>
        )}
        {only !== "plan" && (
          <button
            type="button"
            onClick={() => setPicker("topup")}
            disabled={!canTopup}
            title={topupWaiting ? t("company.credits.topupWaiting") : undefined}
            className={`${button} border border-brand-800 bg-white text-brand-800 hover:bg-brand-50 disabled:border-neutral-200 disabled:text-neutral-500 disabled:hover:bg-white`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("company.credits.addCredits")}
          </button>
        )}
      </div>

      {picker === "plan" && (
        <Modal onClose={() => setPicker(null)} labelledBy={`branch-plan-${branch.id}`}>
          <ModalHeader>
            <h3 id={`branch-plan-${branch.id}`} className="text-lg font-bold text-neutral-900">
              {t("company.credits.pickPlanTitle", { branch: branch.name, month: formatCreditMonth(month, monthNames) })}
            </h3>
          </ModalHeader>
          <ModalBody className="grid gap-2 pb-6">
            {plans.map((plan) => (
              <button
                key={plan.id}
                type="button"
                onClick={() => {
                  setPicker(null);
                  setSelectedPlan(plan);
                }}
                className={optionButton}
              >
                <span className="font-semibold text-neutral-900">{plan.name}</span>
                <span className="text-sm text-neutral-600">
                  {t("credits.profile.planCredits", { count: plan.credits_per_period })} ·{" "}
                  {t("credits.profile.price", { price: formatPriceNumber(plan.price) })}
                </span>
              </button>
            ))}
          </ModalBody>
        </Modal>
      )}
      {picker === "topup" && (
        <Modal onClose={() => setPicker(null)} labelledBy={`branch-topup-${branch.id}`}>
          <ModalHeader>
            <h3 id={`branch-topup-${branch.id}`} className="text-lg font-bold text-neutral-900">
              {t("company.credits.pickTopupTitle", { branch: branch.name })}
            </h3>
          </ModalHeader>
          <ModalBody className="grid gap-2 pb-6">
            {packages.map((topup) => (
              <button
                key={topup.id}
                type="button"
                onClick={() => {
                  setPicker(null);
                  setSelectedTopup(topup);
                }}
                className={optionButton}
              >
                <span className="font-semibold text-neutral-900">
                  +{t("credits.profile.creditsCount", { count: topup.credits })}
                </span>
                <span className="text-sm text-accent-700">{t("credits.profile.price", { price: formatPriceNumber(topup.price) })}</span>
              </button>
            ))}
          </ModalBody>
        </Modal>
      )}
      {selectedPlan && (
        <SubscribeModal
          plan={selectedPlan}
          period={period}
          month={month}
          monthStarted={creditMonthStarted()}
          endpoint={endpoint}
          branchName={branch.name}
          onClose={() => setSelectedPlan(null)}
          onSent={sent}
        />
      )}
      {selectedTopup && (
        <TopupModal
          topup={selectedTopup}
          periodEnd={periodEnd}
          endpoint={endpoint}
          branchName={branch.name}
          onClose={() => setSelectedTopup(null)}
          onSent={sent}
        />
      )}
    </>
  );
}

export default BranchCreditActions;
