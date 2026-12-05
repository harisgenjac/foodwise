import { useId, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { Check, CheckCircle2, X, XCircle } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import Modal, { ModalBody, ModalFooter } from "../product/Modal.js";
import TipButton from "../common/TipButton.js";
import { ICON_BUTTON, ICON_BUTTON_DANGER, ROW_BUTTON_DANGER, ROW_BUTTON_SOFT } from "../common/buttonStyles.js";
import { CARD_INPUT, CARD_LABEL } from "../form/cardFormStyles.js";
import { DIALOG_BODY, DIALOG_CANCEL, DIALOG_DANGER, DIALOG_FOOTER, DIALOG_PRIMARY, DIALOG_TEXT, DialogHeading } from "../common/dialog.js";
import { creditRequestSender, creditRequestUser, describeCreditRequest, formatCreditMonth } from "../../utils/credits.js";
import type { AdminCreditRequest } from "../../types/index.js";

const MAX_NOTE_LENGTH = 500;

export type CreditRequestAction = "approve" | "reject";

// The approve and reject buttons of a pending request; each opens the decision modal. In a table row
// two round 44 px icon buttons with their name as a tooltip; in a phone card (`card`) two full-width
// pills (DataTable's actions).
export function CreditRequestDecisionButtons({
  onDecide,
  card = false,
}: {
  onDecide: (action: CreditRequestAction) => void;
  card?: boolean;
}) {
  const { t } = useTranslation();
  if (card) {
    return (
      <div className="flex gap-2 *:flex-1">
        <button type="button" onClick={() => onDecide("approve")} className={ROW_BUTTON_SOFT}>
          <Check className="h-4 w-4" aria-hidden="true" />
          {t("admin.creditRequests.approve")}
        </button>
        <button type="button" onClick={() => onDecide("reject")} className={ROW_BUTTON_DANGER}>
          <X className="h-4 w-4" aria-hidden="true" />
          {t("admin.creditRequests.reject")}
        </button>
      </div>
    );
  }
  return (
    <div className="flex justify-end gap-2">
      <TipButton label={t("admin.creditRequests.approve")} onClick={() => onDecide("approve")} className={ICON_BUTTON}>
        <Check className="h-[18px] w-[18px]" aria-hidden="true" />
      </TipButton>
      <TipButton label={t("admin.creditRequests.reject")} onClick={() => onDecide("reject")} className={ICON_BUTTON_DANGER}>
        <X className="h-[18px] w-[18px]" aria-hidden="true" />
      </TipButton>
    </div>
  );
}

interface CreditRequestDecisionModalProps {
  request: AdminCreditRequest;
  action: CreditRequestAction;
  onClose: () => void;
  // Called after the decision was saved, to reload whatever shows the request.
  onDone: () => void;
}

// Approves or rejects a pending credit request, with an internal note the user never sees.
function CreditRequestDecisionModal({ request, action, onClose, onDone }: CreditRequestDecisionModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const noteId = useId();
  const hintId = useId();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const requestTypes = t("credits.requestTypes", { returnObjects: true }) as Record<string, string>;
  const monthNames = t("dashboard.months", { returnObjects: true }) as string[];
  const approve = action === "approve";

  const decide = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.post(`/admin/credits/requests/${request.id}/${action}`, { note });
      toast.success(t(approve ? "admin.creditRequests.approved" : "admin.creditRequests.rejected"));
      onClose();
      onDone();
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("admin.common.actionError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <DialogHeading
        id={titleId}
        title={t(approve ? "admin.creditRequests.approveTitle" : "admin.creditRequests.rejectTitle")}
        icon={approve ? CheckCircle2 : XCircle}
        tone={approve ? "success" : "danger"}
      />
      <ModalBody className={DIALOG_BODY}>
        <p className={DIALOG_TEXT}>
          {t(approve ? "admin.creditRequests.approveText" : "admin.creditRequests.rejectText", {
            user: creditRequestUser(request),
            what: `${requestTypes[request.request_type]} (${describeCreditRequest(request, t)})`,
            month: formatCreditMonth(request.period_month, monthNames),
          })}
        </p>
        {creditRequestSender(request, t) && (
          <p className="mt-1 text-sm font-semibold text-brand-800">{creditRequestSender(request, t)}</p>
        )}
        <label htmlFor={noteId} className={`${CARD_LABEL} mt-5`}>
          {t("admin.creditRequests.note")}
        </label>
        <textarea
          id={noteId}
          rows={3}
          maxLength={MAX_NOTE_LENGTH}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-describedby={hintId}
          className={`${CARD_INPUT} h-auto resize-none py-3`}
        />
        <p id={hintId} className="mt-1.5 text-xs text-neutral-600">
          {t("admin.creditRequests.noteHint")}
        </p>
      </ModalBody>
      <ModalFooter className={DIALOG_FOOTER}>
        <button type="button" onClick={onClose} autoFocus={!approve} className={DIALOG_CANCEL}>
          {t("admin.common.cancel")}
        </button>
        <button type="button" onClick={decide} disabled={busy} className={approve ? DIALOG_PRIMARY : DIALOG_DANGER}>
          {approve ? <Check className="h-[18px] w-[18px]" aria-hidden="true" /> : <X className="h-[18px] w-[18px]" aria-hidden="true" />}
          {t(approve ? "admin.creditRequests.approve" : "admin.creditRequests.reject")}
        </button>
      </ModalFooter>
    </Modal>
  );
}

export default CreditRequestDecisionModal;
