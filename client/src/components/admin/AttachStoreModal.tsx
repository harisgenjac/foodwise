import { useId, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { AlertCircle, Link2, Search, Store } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../product/Modal.js";
import { cardInputClass } from "../form/FormCard.js";
import { DIALOG_BODY, DIALOG_CANCEL, DIALOG_FOOTER, DIALOG_TEXT, DialogHeading } from "../common/dialog.js";
import { ROW_BUTTON_PRIMARY } from "../common/buttonStyles.js";
import { useFetch } from "../../hooks/useFetch.js";
import { isProtectedDemoAccount, useAppConfig } from "../../hooks/useAppConfig.js";
import DemoLockButton from "../common/DemoLockButton.js";
import type { User } from "../../types/index.js";

interface AttachStoreModalProps {
  companyId: number;
  companyName: string;
  onClose: () => void;
  onAttached: () => void;
}

// For a chain whose stores are already on the platform: the admin searches the stores and
// attaches one without a company to this company. There is no detach.
function AttachStoreModal({ companyId, companyName, onClose, onAttached }: AttachStoreModalProps) {
  const { t } = useTranslation();
  const config = useAppConfig();
  const titleId = useId();
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const { data: stores, loading } = useFetch<User>("/admin/users", "users", { role: "STORE", q, limit: 20, offset: 0 });
  const candidates = stores.filter((store) => !store.company_id);

  const attach = async (store: User) => {
    if (busyId !== null) return;
    setBusyId(store.id);
    setError("");
    try {
      const response = await api.post(`/admin/companies/${companyId}/branches/attach`, { user_id: store.id });
      toast.success(response.data.message);
      onAttached();
    } catch (err) {
      const message = apiErrorMessage(err);
      setError(message || t("admin.common.actionError"));
      setBusyId(null);
    }
  };

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      {/* The search stays above the scrolling list. */}
      <DialogHeading id={titleId} title={t("admin.companyDetails.attachTitle")} icon={Link2} tone="success" />
      <ModalHeader className="space-y-4 pt-2 sm:px-7">
        <p className={DIALOG_TEXT}>{t("admin.companyDetails.attachText", { name: companyName })}</p>
        {error && (
          <p role="alert" className="flex items-center gap-2 rounded-2xl border border-danger-100 bg-danger-50 px-3.5 py-2.5 text-sm text-danger-700">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
        <span className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("admin.companyDetails.attachSearch")}
            aria-label={t("admin.companyDetails.attachSearch")}
            className={cardInputClass({ icon: true })}
          />
        </span>
      </ModalHeader>
      <ModalBody className={DIALOG_BODY}>
        {loading ? null : candidates.length === 0 ? (
          <p className="pt-2 text-sm text-neutral-600">{t("admin.companyDetails.attachNone")}</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {candidates.map((store) => (
              <li key={store.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate font-bold text-neutral-900">{store.business_name || store.email}</p>
                  <p className="truncate text-xs text-neutral-600">{[store.email, store.city].filter(Boolean).join(" · ")}</p>
                </div>
                {/* On the demo site the seeded independent store stays independent. */}
                <DemoLockButton
                  locked={isProtectedDemoAccount(config, store.email)}
                  align="end"
                  disabled={busyId !== null}
                  onClick={() => attach(store)}
                  className={ROW_BUTTON_PRIMARY}
                >
                  <Store className="h-4 w-4" aria-hidden="true" />
                  {t("admin.companyDetails.attach")}
                </DemoLockButton>
              </li>
            ))}
          </ul>
        )}
      </ModalBody>
      <ModalFooter className={DIALOG_FOOTER}>
        <button type="button" onClick={onClose} className={DIALOG_CANCEL}>
          {t("admin.common.cancel")}
        </button>
      </ModalFooter>
    </Modal>
  );
}

export default AttachStoreModal;
