import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Coins, SlidersHorizontal } from "lucide-react";
import Modal, { ModalBody, ModalFooter, modalFormStyle } from "../product/Modal.js";
import { CardField, cardFieldProps, cardInputClass } from "../form/FormCard.js";
import RequiredHint from "../form/RequiredHint.js";
import { DIALOG_BODY, DIALOG_CANCEL, DIALOG_FOOTER, DIALOG_PRIMARY, DIALOG_TEXT, DialogHeading } from "../common/dialog.js";
import { useFormValidation } from "../../hooks/useFormValidation.js";
import { isBlank, REQUIRED } from "../../utils/validation.js";

const MAX_REASON_LENGTH = 500;

interface AdjustCreditsModalProps {
  busy: boolean;
  onConfirm: (amount: number, reason: string) => void;
  onClose: () => void;
}

// A manual +/− credit correction; the server requires a whole number other than zero and a reason.
function AdjustCreditsModal({ busy, onConfirm, onClose }: AdjustCreditsModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const fieldId = useId();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const { formRef, errorFor, blur, validate } = useFormValidation({
    amount: isBlank(amount) ? REQUIRED : undefined,
    reason: isBlank(reason) ? REQUIRED : undefined,
  });

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy || !validate()) return;
    onConfirm(Number(amount), reason);
  };

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <DialogHeading id={titleId} title={t("admin.userCredits.adjustTitle")} icon={SlidersHorizontal} tone="success" />
      <form ref={formRef} noValidate onSubmit={handleSubmit} className={modalFormStyle}>
        <ModalBody className={`${DIALOG_BODY} space-y-4`}>
          <p className={DIALOG_TEXT}>{t("admin.userCredits.adjustText")}</p>
          <CardField id={`${fieldId}-amount`} label={t("admin.userCredits.amount")} icon={Coins} required error={errorFor("amount")}>
            <input
              {...cardFieldProps(`${fieldId}-amount`, { required: true, error: errorFor("amount") })}
              type="number"
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              onBlur={blur("amount")}
              placeholder="+5 / -2"
              className={cardInputClass({ error: errorFor("amount"), icon: true })}
            />
          </CardField>
          <CardField id={`${fieldId}-reason`} label={t("admin.common.reasonLabel")} required error={errorFor("reason")}>
            <textarea
              {...cardFieldProps(`${fieldId}-reason`, { required: true, error: errorFor("reason") })}
              rows={3}
              maxLength={MAX_REASON_LENGTH}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              onBlur={blur("reason")}
              className={cardInputClass({ error: errorFor("reason"), extra: "h-auto resize-none py-3" })}
            />
          </CardField>
          <RequiredHint />
        </ModalBody>
        <ModalFooter className={DIALOG_FOOTER}>
          <button type="button" onClick={onClose} className={DIALOG_CANCEL}>
            {t("admin.common.cancel")}
          </button>
          <button type="submit" disabled={busy} className={DIALOG_PRIMARY}>
            {t("admin.userCredits.save")}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

export default AdjustCreditsModal;
