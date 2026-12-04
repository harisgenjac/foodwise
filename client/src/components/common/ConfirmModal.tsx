import { useId, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Modal, { ModalBody, ModalFooter, modalFormStyle } from "../product/Modal.js";
import FormField from "../form/FormField.js";
import RequiredHint from "../form/RequiredHint.js";
import { useFormValidation } from "../../hooks/useFormValidation.js";
import { isBlank, REQUIRED } from "../../utils/validation.js";
import {
  DIALOG_BODY,
  DIALOG_CANCEL,
  DIALOG_DANGER,
  DIALOG_FOOTER,
  DIALOG_PRIMARY,
  DIALOG_TEXT,
  DialogHeading,
} from "./dialog.js";

type ConfirmVariant = "success" | "danger";

interface ConfirmModalProps {
  title: string;
  message: ReactNode;
  // Named after the action ("Accept", "Delete product"), never "OK" or "Yes".
  confirmLabel: string;
  cancelLabel?: string;
  variant: ConfirmVariant;
  icon?: LucideIcon;
  busy: boolean;
  // Required reason, sent with the action and shown to the affected user.
  reason?: boolean;
  // Extra content between the message and the buttons, e.g. a summary of what is confirmed.
  children?: ReactNode;
  // Gets the trimmed reason, or "" when no reason is asked.
  onConfirm: (reason: string) => void;
  onClose: () => void;
}

const MAX_REASON_LENGTH = 500;

// The one confirmation dialog for actions that cannot be undone, notify another party or
// spend credits in bulk, in the shared dialog look (common/dialog). Escape and a backdrop click
// cancel; while `busy` the confirm button is disabled, so one request is sent. A danger dialog
// starts on Cancel, so Enter never confirms by accident.
function ConfirmModal({
  title,
  message,
  confirmLabel,
  cancelLabel,
  variant,
  icon,
  busy,
  reason: askReason = false,
  children,
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const [reason, setReason] = useState("");
  const { formRef, errorFor, blur, validate } = useFormValidation({
    reason: askReason && isBlank(reason) ? REQUIRED : undefined,
  });
  const reasonError = errorFor("reason");
  const Icon = icon ?? (variant === "danger" ? AlertTriangle : CheckCircle2);
  const isDanger = variant === "danger";

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy || !validate()) return;
    onConfirm(askReason ? reason.trim() : "");
  };

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <DialogHeading id={titleId} title={title} icon={Icon} tone={variant} />
      <form ref={formRef} noValidate onSubmit={handleSubmit} className={modalFormStyle}>
        <ModalBody className={DIALOG_BODY}>
          <div className={DIALOG_TEXT}>{message}</div>

          {children}

          {askReason && (
            <div className="mt-5">
              <FormField label={t("admin.common.reasonLabel")} required error={reasonError}>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  onBlur={blur("reason")}
                  maxLength={MAX_REASON_LENGTH}
                  rows={3}
                  placeholder={t("admin.common.reasonPlaceholder")}
                  className="w-full resize-none rounded-xl border border-neutral-200 px-3 py-2.5 text-base text-neutral-900 sm:text-sm placeholder:text-neutral-400 focus:border-brand-800 focus:outline-none focus:ring-4 focus:ring-brand-100"
                />
              </FormField>
              {!reasonError && <p className="mt-1 text-xs text-neutral-500">{t("admin.common.reasonHint")}</p>}
              <RequiredHint className="mt-1" />
            </div>
          )}
        </ModalBody>

        <ModalFooter className={DIALOG_FOOTER}>
          <button type="button" onClick={onClose} autoFocus={isDanger} className={DIALOG_CANCEL}>
            {cancelLabel ?? t("common.cancel")}
          </button>
          <button
            type="submit"
            disabled={busy}
            autoFocus={!isDanger}
            className={isDanger ? DIALOG_DANGER : DIALOG_PRIMARY}
          >
            {confirmLabel}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

export default ConfirmModal;
