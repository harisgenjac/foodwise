import { useId, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import api, { apiErrorMessage } from "../../api/axios.js";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../product/Modal.js";
import { formatDisplayDate } from "../../utils/expiry.js";
import type { TopupPackage } from "../../types/index.js";
import { formatPriceNumber } from "../../utils/format.js";

interface TopupModalProps {
  topup: TopupPackage;
  // Last day of the current month, when the extra credits expire.
  periodEnd: string;
  onClose: () => void;
  onSent: () => void;
  // A headquarters adding credits for its branch: where the request goes and the branch's name.
  endpoint?: string;
  branchName?: string;
  // A branch asking its headquarters, which approves it before an admin does.
  toCompany?: string | null;
}

// Explains what extra credits are before the user sends a top-up request (a branch sends it to
// its headquarters, a headquarters for one of its branches).
function TopupModal({
  topup,
  periodEnd,
  onClose,
  onSent,
  endpoint = "/credits/requests",
  branchName,
  toCompany = null,
}: TopupModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const [sending, setSending] = useState(false);

  const send = async () => {
    if (sending) return;
    setSending(true);
    try {
      await api.post(endpoint, { request_type: "TOPUP", topup_package_id: topup.id });
      toast.success(t(toCompany ? "credits.profile.topupSentToCompany" : "credits.profile.topupSent"));
      onSent();
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("credits.profile.requestError"));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <ModalHeader>
        <h3 id={titleId} className="text-lg font-bold text-neutral-900">
          {branchName
            ? t("credits.topupModal.titleForBranch", {
                credits: t("credits.profile.creditsCount", { count: topup.credits }),
                branch: branchName,
              })
            : t(toCompany ? "credits.topupModal.titleToCompany" : "credits.topupModal.title", {
                credits: t("credits.profile.creditsCount", { count: topup.credits }),
              })}
        </h3>
        <p className="mt-1 text-sm text-neutral-500">{t("credits.profile.price", { price: formatPriceNumber(topup.price) })}</p>
      </ModalHeader>

      <ModalBody>
        <div className="space-y-3 rounded-xl bg-neutral-50 p-4 text-sm text-neutral-700">
          <div>
            <p className="font-semibold text-neutral-900">{t("credits.topupModal.whatTitle")}</p>
            <p>{t("credits.topupModal.what")}</p>
          </div>
          <p>{t("credits.modal.chargeStore")}</p>
          <p>{t("credits.topupModal.expiry", { date: formatDisplayDate(periodEnd) })}</p>
        </div>

        <p className="mt-4 text-xs text-neutral-500">
          {toCompany ? t("credits.topupModal.paymentByCompany", { company: toCompany }) : t("credits.modal.payment")}
        </p>
      </ModalBody>

      <ModalFooter>
        <button
          type="button"
          onClick={onClose}
          className="flex-1 cursor-pointer rounded-xl bg-neutral-100 py-2.5 font-medium text-neutral-700 transition-colors hover:bg-neutral-200"
        >
          {t("credits.modal.cancel")}
        </button>
        <button
          type="button"
          onClick={send}
          disabled={sending}
          className="flex-1 cursor-pointer rounded-xl bg-brand-800 py-2.5 font-semibold text-white transition-colors hover:bg-brand-900 disabled:cursor-wait disabled:opacity-60"
        >
          {t("credits.modal.submit")}
        </button>
      </ModalFooter>
    </Modal>
  );
}

export default TopupModal;
