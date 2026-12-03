import { useTranslation } from "react-i18next";
import { PackageCheck } from "lucide-react";
import ConfirmModal from "../common/ConfirmModal.js";
import { formatMoney, formatOrderCode } from "../../utils/orders.js";
import type { PendingPickupAction } from "../../hooks/usePickupActions.js";

interface PickupConfirmModalProps extends PendingPickupAction {
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

// Confirms the handover of a whole order (there is no partial pickup).
function PickupConfirmModal({ order, busy, onClose, onConfirm }: PickupConfirmModalProps) {
  const { t } = useTranslation();
  const values = {
    code: formatOrderCode(order.code),
    business: order.business_name,
    items: t("orders.itemCount", { count: order.item_count }),
    total: formatMoney(order.total),
  };

  return (
    <ConfirmModal
      variant="success"
      icon={PackageCheck}
      title={t("pickups.completeConfirmation")}
      message={t("pickups.completeConfirmationText", values)}
      confirmLabel={t("pickups.confirmCompleteButton")}
      cancelLabel={t("pickups.keepButton")}
      busy={busy}
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
}

export default PickupConfirmModal;
