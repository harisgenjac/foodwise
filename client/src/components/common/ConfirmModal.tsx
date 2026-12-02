import { useId, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Modal, { ModalBody, ModalFooter, ModalHeader, modalFormStyle } from "../product/Modal.js";
import FormField from "../form/FormField.js";
import RequiredHint from "../form/RequiredHint.js";
import { useFormValidation } from "../../hooks/useFormValidation.js";
import { isBlank, REQUIRED } from "../../utils/validation.js";

type ConfirmVariant = "success" | "danger";
// "center": icon, title and text centred, two equal buttons (the default). "start": the newer
// dialogs' look (design/my-product-details/): a square icon tile, everything aligned left and two
// pill buttons on the right.
type ConfirmLayout = "center" | "start";

interface ConfirmModalProps {
  title: string;
  message: ReactNode;
  // Named after the action ("Accept", "Delete product"), never "OK" or "Yes".
  confirmLabel: string;
  cancelLabel?: string;
  variant: ConfirmVariant;
  icon?: LucideIcon;
  layout?: ConfirmLayout;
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

const VARIANT_STYLES: Record<ConfirmVariant, { icon: string; button: string; startButton: string }> = {
  success: {
    icon: "bg-brand-50 text-brand-800",
    button: "bg-brand-800 hover:bg-brand-900",
    startButton: "bg-brand-800 hover:bg-brand-900",
  },
  danger: {
    icon: "bg-danger-50 text-danger-700",
    button: "bg-danger-600 hover:bg-danger-700",
    startButton: "bg-danger-700 hover:bg-danger-800",
  },
};

const LAYOUT_STYLES: Record<
  ConfirmLayout,
  { header: string; icon: string; title: string; message: string; footer: string; cancel: string; confirm: string }
> = {
  center: {
    header: "flex flex-col items-center text-center",
    icon: "mb-4 flex h-12 w-12 items-center justify-center rounded-full",
    title: "text-lg font-bold text-neutral-900",
    message: "text-center text-sm text-neutral-500",
    footer: "pt-6",
    cancel: "flex-1 cursor-pointer rounded-xl bg-neutral-100 py-2.5 font-medium text-neutral-700 transition-colors hover:bg-neutral-200",
    confirm: "flex-1 cursor-pointer rounded-xl py-2.5 font-semibold text-white transition-colors disabled:cursor-wait disabled:opacity-60",
  },
  start: {
    header: "flex flex-col items-start sm:px-7 sm:pt-7",
    icon: "mb-4 flex h-[52px] w-[52px] items-center justify-center rounded-2xl",
    title: "text-[22px] leading-tight font-extrabold break-words text-neutral-900",
    message: "text-[15px] leading-normal text-neutral-600",
    footer: "flex-wrap justify-end pt-5 sm:px-7 sm:pb-7",
    cancel:
      "h-12 cursor-pointer rounded-full border border-neutral-200 bg-white px-5 text-[15px] font-bold text-neutral-900 transition-colors hover:bg-neutral-50 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300",
    confirm:
      "h-12 cursor-pointer rounded-full px-5 text-[15px] font-bold text-white transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300 disabled:cursor-wait disabled:opacity-60",
  },
};

// The one confirmation dialog for actions that cannot be undone, notify another party or
// spend credits in bulk. Escape and a backdrop click cancel; while `busy` the confirm button
// is disabled, so one request is sent. A danger dialog starts on Cancel, so Enter never
// confirms by accident.
function ConfirmModal({
  title,
  message,
  confirmLabel,
  cancelLabel,
  variant,
  icon,
  layout = "center",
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
  const styles = VARIANT_STYLES[variant];
  const look = LAYOUT_STYLES[layout];
  const Icon = icon ?? (variant === "danger" ? AlertTriangle : CheckCircle2);
  const isDanger = variant === "danger";

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy || !validate()) return;
    onConfirm(askReason ? reason.trim() : "");
  };

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <ModalHeader className={look.header}>
        <span className={`${look.icon} ${styles.icon}`}>
          <Icon className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <h3 id={titleId} className={look.title}>
          {title}
        </h3>
      </ModalHeader>
      <form ref={formRef} noValidate onSubmit={handleSubmit} className={modalFormStyle}>
        <ModalBody className={layout === "start" ? "pt-2 sm:px-7" : "pt-1"}>
          <div className={look.message}>{message}</div>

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

        <ModalFooter className={look.footer}>
          <button
            type="button"
            onClick={onClose}
            autoFocus={isDanger}
            className={look.cancel}
          >
            {cancelLabel ?? t("common.cancel")}
          </button>
          <button
            type="submit"
            disabled={busy}
            autoFocus={!isDanger}
            className={`${look.confirm} ${layout === "start" ? styles.startButton : styles.button}`}
          >
            {confirmLabel}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

export default ConfirmModal;
