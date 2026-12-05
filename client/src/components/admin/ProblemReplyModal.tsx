import { useId, useState } from "react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { ChevronDown, ListChecks, MessageSquareWarning } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import Modal, { ModalBody, ModalFooter } from "../product/Modal.js";
import { CardField, cardInputClass } from "../form/FormCard.js";
import { DIALOG_BODY, DIALOG_CANCEL, DIALOG_FOOTER, DIALOG_PRIMARY, DialogHeading } from "../common/dialog.js";
import { formatDateTime } from "../../utils/admin.js";
import { formatOrderCode } from "../../utils/orders.js";
import { PROBLEM_STATUSES, PROBLEM_TEXT_MAX } from "../../utils/problems.js";
import type { AdminOrderProblem, ProblemStatus } from "../../types/index.js";

interface ProblemReplyModalProps {
  problem: AdminOrderProblem;
  onClose: () => void;
  // Called after the report was saved, to reload the list.
  onDone: () => void;
}

// The admin handles one problem report: its status and a reply to the restaurant
// (PATCH /admin/problems/:id). The restaurant is notified of a new reply and of a resolution.
function ProblemReplyModal({ problem, onClose, onDone }: ProblemReplyModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const fieldId = useId();
  const [status, setStatus] = useState<ProblemStatus>(problem.status);
  const [reply, setReply] = useState(problem.admin_reply ?? "");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const body: { status: ProblemStatus; reply?: string } = { status };
      if (reply.trim() !== "" && reply.trim() !== problem.admin_reply) body.reply = reply.trim();
      await api.patch(`/admin/problems/${problem.id}`, body);
      toast.success(t("admin.problems.saved"));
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
        title={t("admin.problems.modalTitle", { code: formatOrderCode(problem.order_code) })}
        icon={MessageSquareWarning}
        tone="warning"
      />
      <ModalBody className={`${DIALOG_BODY} space-y-4`}>
        <div className="rounded-2xl bg-[#FAFAF7] p-3.5 text-sm">
          <p className="font-bold text-neutral-900">{t(`orders.problems.reasons.${problem.reason}`)}</p>
          <p className="mt-1 whitespace-pre-line text-neutral-700">{problem.text ?? t("admin.problems.noText")}</p>
          <p className="mt-2 text-xs text-neutral-600">
            {t("admin.problems.reportedBy", {
              restaurant: problem.restaurant_name ?? problem.restaurant_email,
              time: formatDateTime(problem.created_at),
            })}
          </p>
        </div>
        <CardField id={`${fieldId}-status`} label={t("admin.problems.status")} icon={ListChecks}>
          <select
            id={`${fieldId}-status`}
            value={status}
            onChange={(event) => setStatus(event.target.value as ProblemStatus)}
            className={cardInputClass({ icon: true, extra: "cursor-pointer appearance-none pr-10" })}
          >
            {PROBLEM_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`orders.problems.statuses.${value}`)}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 h-[18px] w-[18px] -translate-y-1/2 text-neutral-600" aria-hidden="true" />
        </CardField>
        <div>
          <CardField id={`${fieldId}-reply`} label={t("admin.problems.reply")}>
            <textarea
              id={`${fieldId}-reply`}
              rows={4}
              maxLength={PROBLEM_TEXT_MAX}
              value={reply}
              onChange={(event) => setReply(event.target.value)}
              aria-describedby={`${fieldId}-hint`}
              className={cardInputClass({ extra: "h-auto resize-none py-3" })}
            />
          </CardField>
          <p id={`${fieldId}-hint`} className="mt-1.5 text-[13px] text-neutral-600">
            {t("admin.problems.replyHint")}
          </p>
        </div>
      </ModalBody>
      <ModalFooter className={DIALOG_FOOTER}>
        <button type="button" onClick={onClose} className={DIALOG_CANCEL}>
          {t("admin.common.cancel")}
        </button>
        <button type="button" onClick={save} disabled={busy} className={DIALOG_PRIMARY}>
          {t("admin.problems.save")}
        </button>
      </ModalFooter>
    </Modal>
  );
}

export default ProblemReplyModal;
