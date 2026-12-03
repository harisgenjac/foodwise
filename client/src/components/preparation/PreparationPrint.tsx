import { useTranslation } from "react-i18next";
import { useAuth } from "../../context/AuthContext.js";
import { formatClock } from "../../utils/delivery.js";
import { formatDotDate } from "../../utils/expiry.js";
import { formatAmount, formatOrderCode, isReduced } from "../../utils/orders.js";
import { preparedLines, weekdayDate } from "../../utils/preparation.js";
import type { PackingOrder } from "../../types/index.js";
import type { PrintKind } from "./PreparationOrder.js";

interface PreparationPrintProps {
  kind: PrintKind;
  order: PackingOrder;
  // When the print was asked for (the A4 list's footer).
  printedAt: Date;
}

// What Priprema prints for one order (design/preparation/print-list-a4 and print-bag-label): only
// on paper (hidden on screen; the page hides everything else while printing). The A4 list has a box
// per line to tick by hand and the signature lines; the bag label is 100 × 70 mm (its own @page)
// and also fits the top of an A4 sheet.
function PreparationPrint({ kind, order, printedAt }: PreparationPrintProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const isDelivery = order.fulfilment_method === "DELIVERY";
  const lines = preparedLines(order);
  const code = formatOrderCode(order.code);
  const storeName = user?.business_name ?? "";
  const readyDate = new Date(order.ready_time);

  if (kind === "label") {
    return (
      <div data-testid="print-label" className="hidden font-jakarta text-neutral-900 print:block">
        <style>{"@page { size: 100mm 70mm; margin: 0; }"}</style>
        <div className="flex h-[70mm] w-[100mm] flex-col gap-2 overflow-hidden bg-white px-5 py-4">
          <div className="flex items-center justify-between">
            <span className="rounded-lg border-2 border-neutral-900 px-2.5 py-1 text-sm font-extrabold tracking-[0.04em] uppercase">
              {t(isDelivery ? "packing.methodDelivery" : "packing.methodPickup")}
            </span>
            <span className="text-sm font-semibold">{formatDotDate(order.ready_time)}</span>
          </div>
          <p className="text-[64px] leading-none font-extrabold tracking-[-0.03em]">{code}</p>
          <p className="truncate text-xl font-extrabold">{order.business_name}</p>
          <div className="mt-auto flex items-end justify-between border-t-2 border-neutral-900 pt-2">
            <div>
              <p className="text-xs font-bold uppercase">{t(isDelivery ? "packing.label.courier" : "packing.methodPickup")}</p>
              <p className="text-[32px] leading-none font-extrabold">{formatClock(order.ready_time)}</p>
            </div>
            <div className="text-right text-sm">
              <p>{t("packing.label.items", { count: lines.length })}</p>
              <p className="font-bold">{storeName}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="print-list" className="hidden font-jakarta text-neutral-900 print:block">
      <style>{"@page { size: A4; margin: 14mm; }"}</style>
      <div className="flex min-h-[260mm] flex-col gap-7 bg-white">
        <div className="flex items-start justify-between border-b-[3px] border-neutral-900 pb-5">
          <div>
            <p className="text-sm font-bold tracking-[0.04em] uppercase">{t("packing.list.title")}</p>
            <p className="text-[56px] leading-[1.1] font-extrabold tracking-[-0.02em]">{code}</p>
            <p className="mt-1.5 text-xl font-bold">{order.business_name}</p>
            {order.party_phone && <p className="text-[15px]">{t("packing.list.phone", { phone: order.party_phone })}</p>}
          </div>
          <div className="text-right">
            <p className="text-sm font-bold uppercase">{t(isDelivery ? "packing.list.delivery" : "packing.list.pickup")}</p>
            <p className="text-5xl font-extrabold">{formatClock(order.ready_time)}</p>
            <p className="text-[15px]">{weekdayDate(readyDate, t)}</p>
          </div>
        </div>
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-neutral-900 text-left text-[13px] tracking-[0.04em] uppercase">
              <th scope="col" className="py-2">
                <span aria-hidden="true">✓</span>
                <span className="sr-only">{t("packing.list.done")}</span>
              </th>
              <th scope="col" className="p-2">{t("packing.list.product")}</th>
              <th scope="col" className="py-2 text-right">{t("packing.list.quantity")}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((item) => (
              <tr key={item.id} className="border-b border-neutral-300">
                <td className="w-10 py-3.5">
                  <span className="block h-6 w-6 rounded border-2 border-neutral-900" />
                </td>
                <td className="px-2 py-3.5 text-lg font-bold">
                  {item.product_name}
                  {isReduced(item) && (
                    <span className="block text-[13px] font-medium text-neutral-700">
                      {t("packing.list.reduced", { amount: formatAmount(item.ordered_quantity, item.unit) })}
                    </span>
                  )}
                </td>
                <td className="py-3.5 text-right text-[22px] font-extrabold whitespace-nowrap">{formatAmount(item.quantity, item.unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[15px]">
          {t("packing.list.total")} <b>{lines.length}</b>
        </p>
        <div className="mt-auto grid grid-cols-2 gap-10 text-[15px]">
          <p className="border-t border-neutral-900 pt-2">{t("packing.list.preparedBy")}</p>
          <p className="border-t border-neutral-900 pt-2">{t("packing.list.time")}</p>
        </div>
        <div className="flex justify-between text-xs text-neutral-600">
          <span>{t("packing.list.footer", { store: storeName })}</span>
          <span>{t("packing.list.printedAt", { date: formatDotDate(printedAt.toISOString()), time: formatClock(printedAt.toISOString()) })}</span>
        </div>
      </div>
    </div>
  );
}

export default PreparationPrint;
