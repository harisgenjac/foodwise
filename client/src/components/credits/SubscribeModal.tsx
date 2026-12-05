import { useId, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import api, { apiErrorMessage } from "../../api/axios.js";
import { Coins } from "lucide-react";
import Modal, { ModalBody, ModalFooter } from "../product/Modal.js";
import {
  CHOICE_RADIO,
  DIALOG_BODY,
  DIALOG_CANCEL,
  DIALOG_FOOTER,
  DIALOG_PRIMARY,
  DialogHeading,
  choiceCard,
} from "../common/dialog.js";
import { formatPrice } from "../../utils/format.js";
import AutoRenewTooltip from "./AutoRenewTooltip.js";
import { formatCreditMonth } from "../../utils/credits.js";
import type { Plan } from "../../types/index.js";

interface SubscribeModalProps {
  plan: Plan;
  // "current" while the user has no subscription this month, else "next" (a plan change).
  period: "current" | "next";
  month: string;
  // True when the current month has already started (any day but the 1st).
  monthStarted: boolean;
  onClose: () => void;
  onSent?: () => void;
  // Only confirms the choice (this month only or auto-renew) without sending: My profile sends the
  // request itself when the page is saved.
  onConfirm?: (autoRenew: boolean) => void;
  // A headquarters choosing for its branch: where the request goes and the branch's name for the title.
  endpoint?: string;
  branchName?: string;
}

// Explains credits in plain words before the user (or a headquarters for its branch) sends a
// subscription request, and lets them choose this month only or auto-renew. With `onConfirm` it
// sends nothing and hands the choice back (My profile sends it with the rest of the page).
function SubscribeModal({
  plan,
  period,
  month,
  monthStarted,
  onClose,
  onSent,
  onConfirm,
  endpoint = "/credits/requests",
  branchName,
}: SubscribeModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const [autoRenew, setAutoRenew] = useState(false);
  const [sending, setSending] = useState(false);
  // "od januara 2027" takes the genitive; "za januar 2027" the plain name.
  const monthNames = t(period === "current" ? "dashboard.months" : "dashboard.monthsGenitive", {
    returnObjects: true,
  }) as string[];

  const send = async () => {
    if (onConfirm) {
      onConfirm(autoRenew);
      return;
    }
    if (sending) return;
    setSending(true);
    try {
      await api.post(endpoint, {
        request_type: "SUBSCRIPTION",
        plan_id: plan.id,
        period,
        auto_renew: autoRenew,
      });
      toast.success(t("credits.modal.sent"));
      onSent?.();
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("credits.profile.requestError"));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <DialogHeading
        id={titleId}
        icon={Coins}
        tone="success"
        title={
          branchName
            ? t("credits.modal.titleForBranch", { plan: plan.name, branch: branchName })
            : t("credits.modal.title", { plan: plan.name })
        }
        subtitle={`${t("credits.profile.planCredits", { count: plan.credits_per_period })} · ${formatPrice(plan.price)}`}
      />

      <ModalBody className={DIALOG_BODY}>
        <div className="space-y-3 rounded-2xl bg-neutral-50 p-4 text-sm text-neutral-700">
          <div>
            <p className="font-semibold text-neutral-900">{t("credits.modal.whatTitle")}</p>
            <p>{t("credits.modal.chargeStore")}</p>
          </div>
          <div>
            <p className="font-semibold text-neutral-900">{t("credits.modal.refundTitle")}</p>
            <p>{t("credits.modal.refundStore")}</p>
          </div>
          <p>{t("credits.modal.expiry")}</p>
          <p>{t("credits.modal.balance")}</p>
        </div>

        <p className="mt-4 text-sm text-neutral-700">
          {t(period === "current" ? "credits.modal.forCurrent" : "credits.modal.forNext", {
            month: formatCreditMonth(month, monthNames),
          })}
        </p>
        {period === "current" && monthStarted && (
          <p className="mt-1 text-xs text-warning-700">{t("credits.modal.smallerPlanHint")}</p>
        )}

        <fieldset className="mt-3 flex flex-col gap-2">
          <legend className="sr-only">{t("credits.profile.autoRenew")}</legend>
          <label className={choiceCard(!autoRenew)}>
            <input type="radio" name="renewal" checked={!autoRenew} onChange={() => setAutoRenew(false)} className={CHOICE_RADIO} />
            {t("credits.modal.thisMonthOnly")}
          </label>
          <div className="flex items-center gap-2">
            <label className={`${choiceCard(autoRenew)} flex-1`}>
              <input type="radio" name="renewal" checked={autoRenew} onChange={() => setAutoRenew(true)} className={CHOICE_RADIO} />
              {t("credits.modal.autoRenew")}
            </label>
            <AutoRenewTooltip />
          </div>
        </fieldset>

        <p className="mt-4 text-xs text-neutral-500">{t("credits.modal.payment")}</p>
      </ModalBody>

      <ModalFooter className={DIALOG_FOOTER}>
        <button type="button" onClick={onClose} className={DIALOG_CANCEL}>
          {t("credits.modal.cancel")}
        </button>
        <button type="button" onClick={send} disabled={sending} className={DIALOG_PRIMARY}>
          {t("credits.modal.submit")}
        </button>
      </ModalFooter>
    </Modal>
  );
}

export default SubscribeModal;
