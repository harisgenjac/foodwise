import { useId, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { AlertCircle, Building2, PencilLine } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import Modal, { ModalBody, ModalFooter, modalFormStyle } from "../product/Modal.js";
import { CardField, cardFieldProps, cardInputClass } from "../form/FormCard.js";
import RequiredHint from "../form/RequiredHint.js";
import { DIALOG_BODY, DIALOG_CANCEL, DIALOG_FOOTER, DIALOG_PRIMARY, DIALOG_TEXT, DialogHeading } from "../common/dialog.js";
import { useFormValidation } from "../../hooks/useFormValidation.js";
import { isBlank, REQUIRED } from "../../utils/validation.js";
import type { Company } from "../../types/index.js";

interface EditCompanyModalProps {
  company: Company;
  onClose: () => void;
  onSaved: () => void;
}

// Only an admin changes a company's name; the description can be edited by both sides.
function EditCompanyModal({ company, onClose, onSaved }: EditCompanyModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const fieldId = useId();
  const [name, setName] = useState(company.name);
  const [description, setDescription] = useState(company.description ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const { formRef, errorFor, blur, validate } = useFormValidation({
    name: isBlank(name) ? REQUIRED : undefined,
  });

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving || !validate()) return;
    setSaving(true);
    setError("");
    try {
      const response = await api.put(`/admin/companies/${company.id}`, { name, description });
      toast.success(response.data.message);
      onSaved();
    } catch (err) {
      const message = apiErrorMessage(err);
      setError(message || t("admin.common.actionError"));
      setSaving(false);
    }
  };

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <DialogHeading id={titleId} title={t("admin.companyDetails.editTitle")} icon={PencilLine} tone="success" />
      <form ref={formRef} noValidate onSubmit={handleSubmit} className={modalFormStyle}>
        <ModalBody className={`${DIALOG_BODY} space-y-4`}>
          <p className={DIALOG_TEXT}>{t("admin.companyDetails.editText", { name: company.name })}</p>
          {error && (
            <p role="alert" className="flex items-center gap-2 rounded-2xl border border-danger-100 bg-danger-50 px-3.5 py-2.5 text-sm text-danger-700">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}

          <CardField id={`${fieldId}-name`} label={t("admin.companyDetails.name")} icon={Building2} required error={errorFor("name")}>
            <input
              {...cardFieldProps(`${fieldId}-name`, { required: true, error: errorFor("name") })}
              type="text"
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
              onBlur={blur("name")}
              className={cardInputClass({ error: errorFor("name"), icon: true })}
            />
          </CardField>
          <CardField id={`${fieldId}-description`} label={t("admin.companyDetails.description")}>
            <textarea
              id={`${fieldId}-description`}
              value={description}
              maxLength={1000}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              className={cardInputClass({ extra: "h-auto resize-none py-3" })}
            />
          </CardField>
          <RequiredHint />
        </ModalBody>

        <ModalFooter className={DIALOG_FOOTER}>
          <button type="button" onClick={onClose} className={DIALOG_CANCEL}>
            {t("admin.common.cancel")}
          </button>
          <button type="submit" disabled={saving} className={DIALOG_PRIMARY}>
            {t("admin.companyDetails.save")}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

export default EditCompanyModal;
