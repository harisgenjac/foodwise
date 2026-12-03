import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Check, ChevronRight, Printer, RotateCcw, ShoppingBag, StickyNote, Truck, FileText } from "lucide-react";
import ActionsMenu from "../common/ActionsMenu.js";
import OrderImage from "../order/OrderImage.js";
import { PAGE_CARD } from "../orderPage/styles.js";
import { getCategoryIcon, getCategoryTint } from "../../utils/categoryIcons.js";
import { formatClock } from "../../utils/delivery.js";
import { formatAmount, formatOrderCode, isReduced } from "../../utils/orders.js";
import { preparedLines, timeLeftText } from "../../utils/preparation.js";
import type { PackingOrder } from "../../types/index.js";

export type PrintKind = "list" | "label";

interface PreparationOrderProps {
  order: PackingOrder;
  checked: Set<number>;
  onToggle: (itemId: number) => void;
  onReady: () => void;
  onUnready: () => void;
  onPrint: (kind: PrintKind) => void;
  busy: boolean;
  now: number;
}

const FOCUS = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";

// The right card of Priprema (design/preparation/): the selected order with its restaurant, ready
// time, method and courier, the accepted items with a checkbox each (local notes), the progress, and
// the footer: the print menu and "Označi kao spremno" (once every item is checked), or, when ready,
// the time it was marked and "Vrati u pripremu".
function PreparationOrder({ order, checked, onToggle, onReady, onUnready, onPrint, busy, now }: PreparationOrderProps) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const isDelivery = order.fulfilment_method === "DELIVERY";
  const ready = Boolean(order.prepared_at);
  const lines = preparedLines(order);
  const doneCount = ready ? lines.length : lines.filter((item) => checked.has(item.id)).length;
  const allChecked = doneCount === lines.length;
  const percent = lines.length === 0 ? 100 : Math.round((doneCount / lines.length) * 100);
  const code = formatOrderCode(order.code);
  const courier = isDelivery ? order.delivery?.courier_name : null;

  return (
    <section
      aria-labelledby="preparation-order-title"
      data-testid="preparation-order"
      className={`${PAGE_CARD} flex min-w-0 flex-col gap-[18px] p-5 sm:p-[26px] lg:flex-[999_1_520px]`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <OrderImage logoUrl={order.party_logo_url ?? null} className="h-10 w-10 shrink-0 rounded-xl" />
          <div className="min-w-0">
            <h2 id="preparation-order-title" className="text-[22px] font-extrabold sm:text-[26px]">
              <Link
                to={`/orders/${order.id}`}
                className={`inline-flex items-center gap-1.5 rounded-sm hover:text-brand-800 hover:underline hover:underline-offset-4 ${FOCUS}`}
              >
                {t("orders.title", { code })}
                <ChevronRight className="h-5 w-5 text-neutral-600" aria-hidden="true" />
              </Link>
            </h2>
            <p className="text-sm text-neutral-700">
              {order.business_name}
              {order.party_phone && (
                <>
                  {" · "}
                  <a href={`tel:${order.party_phone}`} className={`rounded-sm font-bold text-brand-800 hover:underline ${FOCUS}`}>
                    {order.party_phone}
                  </a>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[32px] leading-none font-extrabold text-brand-800">{formatClock(order.ready_time)}</p>
          <p className="mt-1 text-[13px] text-neutral-600">
            {t(isDelivery ? "packing.forCourier" : "packing.forPickup")} ·{" "}
            {ready ? t("packing.readyAt", { time: formatClock(order.prepared_at!) }) : timeLeftText(order.ready_time, now, t)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex h-[26px] items-center gap-1.5 rounded-full bg-brand-50 px-2.5 text-xs font-extrabold text-brand-800">
          {isDelivery ? <Truck className="h-3.5 w-3.5" aria-hidden="true" /> : <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />}
          {t(isDelivery ? "packing.methodDelivery" : "packing.methodPickup")}
        </span>
        {courier && <span className="text-[13px] text-neutral-700">{t("packing.courier", { name: courier })}</span>}
      </div>

      <ul className="flex flex-col gap-2" aria-label={t("packing.itemsLabel")}>
        {lines.map((item) => {
          const isChecked = ready || checked.has(item.id);
          const Icon = getCategoryIcon(item.category);
          return (
            <li key={item.id}>
              <label
                className={`flex min-h-[52px] items-center gap-3 rounded-xl px-2.5 py-2 ${ready ? "" : "cursor-pointer"} ${
                  isChecked ? "bg-brand-50" : "bg-neutral-50"
                }`}
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  disabled={ready}
                  onChange={() => onToggle(item.id)}
                  aria-label={t("packing.itemCheck", { name: item.product_name })}
                  className="h-6 w-6 shrink-0 cursor-pointer accent-brand-800 disabled:cursor-default"
                />
                <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${getCategoryTint(item.category)}`}>
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-[15px] font-bold ${isChecked ? "text-neutral-600 line-through" : "text-neutral-900"}`}>
                    {item.product_name}
                  </span>
                  {isReduced(item) && (
                    <span className="block text-xs font-semibold text-accent-800">
                      {t("packing.reduced", { amount: formatAmount(item.ordered_quantity, item.unit) })}
                    </span>
                  )}
                </span>
                <span className="text-xl font-extrabold whitespace-nowrap">{formatAmount(item.quantity, item.unit)}</span>
              </label>
            </li>
          );
        })}
      </ul>

      <div className="flex items-center gap-2.5">
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={lines.length}
          aria-valuenow={doneCount}
          aria-label={t("packing.progressLabel")}
          className="h-2 flex-1 overflow-hidden rounded-full bg-[#F0EFEC]"
        >
          <div className="h-full rounded-full bg-brand-800 transition-[width]" style={{ width: `${percent}%` }} />
        </div>
        <span className="text-sm font-bold text-neutral-600">{t("packing.progress", { checked: doneCount, total: lines.length })}</span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-neutral-100 pt-1.5">
        <div className="relative">
          <ActionsMenu
            label={t("packing.print")}
            menuLabel={t("packing.printMenu")}
            trigger={{ text: t("packing.print"), icon: Printer }}
            placement="below"
            open={menuOpen}
            onOpenChange={setMenuOpen}
            items={[
              { key: "list", label: t("packing.printList"), description: t("packing.printListHint"), icon: FileText, onSelect: () => onPrint("list") },
              { key: "label", label: t("packing.printLabel"), description: t("packing.printLabelHint"), icon: StickyNote, onSelect: () => onPrint("label") },
            ]}
          />
        </div>
        {ready ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex h-12 items-center gap-2 rounded-full bg-brand-100 px-4 text-[15px] font-extrabold whitespace-nowrap text-brand-900">
              <Check className="h-[18px] w-[18px]" strokeWidth={3} aria-hidden="true" />
              {t("packing.readySince", { time: formatClock(order.prepared_at!) })}
            </span>
            <button
              type="button"
              onClick={onUnready}
              disabled={busy}
              className={`flex h-11 cursor-pointer items-center gap-1.5 rounded-full px-2 text-[13px] font-bold text-neutral-600 hover:underline disabled:cursor-not-allowed ${FOCUS}`}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {t("packing.unready")}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onReady}
            disabled={!allChecked || busy}
            className={`flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full px-[18px] text-[15px] font-extrabold whitespace-nowrap disabled:cursor-not-allowed ${
              allChecked ? "bg-brand-800 text-white hover:bg-brand-900" : "bg-neutral-200 text-neutral-600"
            } ${FOCUS}`}
          >
            <Check className="h-[18px] w-[18px]" strokeWidth={2.6} aria-hidden="true" />
            {t("packing.markReady")}
          </button>
        )}
      </div>
    </section>
  );
}

export default PreparationOrder;
