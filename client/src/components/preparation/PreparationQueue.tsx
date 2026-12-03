import { useTranslation } from "react-i18next";
import { Check } from "lucide-react";
import Tabs from "../common/Tabs.js";
import { PAGE_CARD } from "../orderPage/styles.js";
import { formatClock } from "../../utils/delivery.js";
import { formatOrderCode } from "../../utils/orders.js";
import { preparedLines, readyTone, type ReadyTone } from "../../utils/preparation.js";
import type { PackingOrder } from "../../types/index.js";

export type PreparationTab = "preparing" | "ready";

interface PreparationQueueProps {
  tab: PreparationTab;
  onTabChange: (tab: PreparationTab) => void;
  preparing: PackingOrder[];
  ready: PackingOrder[];
  selectedId: number | null;
  onSelect: (orderId: number) => void;
  // How many items of each order are checked (the local checkboxes).
  checkedCount: (order: PackingOrder) => number;
  now: number;
}

const TIME_BOX: Record<ReadyTone, string> = {
  urgent: "bg-accent-700 text-white",
  ready: "bg-brand-100 text-brand-900",
  normal: "bg-brand-50 text-brand-900",
};

// The left card of Priprema (design/preparation/): the tabs "U pripremi" / "Spremno" and the
// orders by ready time. A row shows the time box (orange from 15 minutes before the time, green
// once ready), the code, the restaurant and how many items are checked; ready rows get a green check.
function PreparationQueue({ tab, onTabChange, preparing, ready, selectedId, onSelect, checkedCount, now }: PreparationQueueProps) {
  const { t } = useTranslation();
  const orders = tab === "preparing" ? preparing : ready;

  return (
    <section
      aria-label={t("packing.queueLabel")}
      className={`${PAGE_CARD} flex w-full flex-col gap-2 p-3.5 lg:max-w-[380px] lg:flex-[1_1_320px]`}
    >
      <Tabs
        tabs={[
          { key: "preparing", label: t("packing.tabs.preparing"), count: preparing.length },
          { key: "ready", label: t("packing.tabs.ready"), count: ready.length },
        ]}
        active={tab}
        onChange={onTabChange}
        label={t("packing.tabs.label")}
        idPrefix="preparation"
      />
      <div
        role="tabpanel"
        id={`preparation-panel-${tab}`}
        aria-labelledby={`preparation-tab-${tab}`}
        className="flex flex-col gap-2"
      >
        {orders.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-neutral-600">
            {t(tab === "preparing" ? "packing.emptyPreparing" : "packing.emptyReady")}
          </p>
        ) : (
          orders.map((order) => {
            const selected = order.id === selectedId;
            const tone = readyTone(order, now);
            const total = preparedLines(order).length;
            const checked = order.prepared_at ? total : checkedCount(order);
            return (
              <button
                key={order.id}
                type="button"
                aria-pressed={selected}
                data-testid="preparation-row"
                onClick={() => onSelect(order.id)}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl p-3 text-left focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300 ${
                  selected ? "border-2 border-brand-800 bg-brand-50" : "border border-[#EEEDEB] bg-white hover:bg-neutral-50"
                }`}
              >
                <span className={`flex w-16 shrink-0 flex-col items-center rounded-xl py-1.5 ${TIME_BOX[tone]}`}>
                  <span className="text-base font-extrabold">{formatClock(order.ready_time)}</span>
                  <span className="text-[10px] font-bold">
                    {t(order.fulfilment_method === "DELIVERY" ? "packing.forCourier" : "packing.forPickup")}
                  </span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <b className="text-[15px] text-neutral-900">{formatOrderCode(order.code)}</b>
                  <span className="truncate text-[13px] text-neutral-600">{order.business_name}</span>
                  <span className="text-xs font-bold text-neutral-700">
                    {t("packing.progress", { checked, total })}
                  </span>
                </span>
                {order.prepared_at && (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-800 text-white">
                    <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
                    <span className="sr-only">{t("packing.readyMark")}</span>
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}

export default PreparationQueue;
