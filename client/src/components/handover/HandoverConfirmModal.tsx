import { Trans, useTranslation } from "react-i18next";
import { HandHelping } from "lucide-react";
import ConfirmModal from "../common/ConfirmModal.js";
import { formatKm } from "../dashboard/OfferCard.js";
import { formatAmount, formatOrderCode } from "../../utils/orders.js";
import { preparedLines } from "../../utils/preparation.js";
import type { Order } from "../../types/index.js";

interface HandoverConfirmModalProps {
  order: Order;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

// Predaja's confirmation of a pickup (design/handover/handover-confirm): the restaurant, the item
// count and total, the accepted items with their quantities, and that the handover is final.
// "Predaj" sends POST /orders/:id/complete (usePickupActions). Escape, the backdrop and Odustani close
// it; Tab stays inside (Modal).
function HandoverConfirmModal({ order, busy, onClose, onConfirm }: HandoverConfirmModalProps) {
  const { t, i18n } = useTranslation();
  const lines = preparedLines(order);

  return (
    <ConfirmModal
      variant="success"
      layout="start"
      icon={HandHelping}
      title={t("handover.confirm.title", { code: formatOrderCode(order.code) })}
      message={
        <Trans
          i18nKey="handover.confirm.text"
          values={{
            restaurant: order.business_name,
            items: t("orders.itemCount", { count: lines.length }),
            total: formatKm(Number(order.total), i18n.language),
          }}
          components={{ b: <b className="font-bold text-neutral-900" /> }}
        />
      }
      confirmLabel={t("handover.handOver")}
      cancelLabel={t("handover.confirm.cancel")}
      busy={busy}
      onConfirm={onConfirm}
      onClose={onClose}
    >
      <ul data-testid="handover-confirm-items" className="mt-4 flex flex-col gap-2 rounded-[14px] bg-neutral-50 px-3.5 py-3">
        {lines.map((item) => (
          <li key={item.id} className="flex justify-between gap-4 text-[15px] text-neutral-900">
            <span className="min-w-0 font-semibold break-words">{item.product_name}</span>
            <b className="shrink-0 font-bold whitespace-nowrap">{formatAmount(item.quantity, item.unit)}</b>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[13px] text-neutral-600">{t("handover.confirm.final")}</p>
    </ConfirmModal>
  );
}

export default HandoverConfirmModal;
