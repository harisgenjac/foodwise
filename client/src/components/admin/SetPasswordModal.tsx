import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyRound, Lock } from "lucide-react";
import Modal, { ModalBody, ModalFooter, modalFormStyle } from "../product/Modal.js";
import { CardField, cardFieldProps, cardInputClass } from "../form/FormCard.js";
import RequiredHint from "../form/RequiredHint.js";
import { DIALOG_BODY, DIALOG_CANCEL, DIALOG_FOOTER, DIALOG_PRIMARY, DIALOG_TEXT, DialogHeading } from "../common/dialog.js";
import { useFormValidation } from "../../hooks/useFormValidation.js";
import { REQUIRED } from "../../utils/validation.js";

interface SetPasswordModalProps {
  name: string;
  busy: boolean;
  onConfirm: (password: string) => void;
  onClose: () => void;
}

// The admin sets a temporary password, typed twice; the user must change it at the next login.
function SetPasswordModal({ name, busy, onConfirm, onClose }: SetPasswordModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const fieldId = useId();
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const { formRef, errorFor, blur, validate } = useFormValidation({
    password: password ? undefined : REQUIRED,
    repeat: !repeat ? REQUIRED : repeat !== password ? "admin.userDetails.passwordMismatch" : undefined,
  });

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validate()) return;
    onConfirm(password);
  };

  const passwordField = (field: "password" | "repeat", label: string, value: string, onChange: (value: string) => void) => (
    <CardField id={`${fieldId}-${field}`} label={label} icon={Lock} required error={errorFor(field)}>
      <input
        {...cardFieldProps(`${fieldId}-${field}`, { required: true, error: errorFor(field) })}
        type="password"
        autoComplete="new-password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={blur(field)}
        className={cardInputClass({ error: errorFor(field), icon: true })}
      />
    </CardField>
  );

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <DialogHeading id={titleId} title={t("admin.userDetails.passwordTitle")} icon={KeyRound} tone="success" />
      <form ref={formRef} noValidate onSubmit={handleSubmit} className={modalFormStyle}>
        <ModalBody className={`${DIALOG_BODY} space-y-4`}>
          <p className={DIALOG_TEXT}>{t("admin.userDetails.passwordText", { name })}</p>
          {passwordField("password", t("admin.userDetails.newPassword"), password, setPassword)}
          {passwordField("repeat", t("admin.userDetails.confirmPassword"), repeat, setRepeat)}
          <div className="space-y-1">
            <p className="text-[13px] text-neutral-600">{t("auth.passwordHint")}</p>
            <RequiredHint />
          </div>
        </ModalBody>
        <ModalFooter className={DIALOG_FOOTER}>
          <button type="button" onClick={onClose} className={DIALOG_CANCEL}>
            {t("admin.common.cancel")}
          </button>
          <button type="submit" disabled={busy} className={DIALOG_PRIMARY}>
            {t("admin.userDetails.savePassword")}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

export default SetPasswordModal;
