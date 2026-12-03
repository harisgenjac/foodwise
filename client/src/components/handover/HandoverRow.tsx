import type { Ref } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Bike, Check, HandHelping, ShoppingBag, Truck } from "lucide-react";
import OrderImage from "../order/OrderImage.js";
import { formatKm } from "../dashboard/OfferCard.js";
import { formatOrderCode } from "../../utils/orders.js";
import { preparedLines } from "../../utils/preparation.js";
import { arrivalTime, formatClock, isDelivery, productsSummary, relativeTimeText } from "../../utils/handover.js";
import type { Order } from "../../types/index.js";

interface HandoverRowProps {
  order: Order;
  now: number;
  // The typed code matches this order: a green outline.
  highlighted: boolean;
  onHandover: (order: Order) => void;
  ref?: Ref<HTMLElement>;
}

// One ready order on Predaja's Danas (design/handover/): the time box (light green when the
// restaurant comes, light blue for the courier), the restaurant's logo, the code (a link to the
// order), the method and "Spremno HH:MM" pills, the restaurant and its phone, the products, and for
// a delivery the courier or the delivery's state. A pickup has "Predaj"; a delivery has no action,
// the courier's pickup moves it to Predano. Stacks on phones.
function HandoverRow({ order, now, highlighted, onHandover, ref }: HandoverRowProps) {
  const { t, i18n } = useTranslation();
  const delivery = isDelivery(order);
  const time = arrivalTime(order);
  const lines = preparedLines(order);
  const courier = order.delivery?.courier_name ? order.delivery : null;
  const code = formatOrderCode(order.code);

  return (
    <article
      ref={ref}
      data-testid="handover-row"
      data-code={order.code}
      data-highlighted={highlighted || undefined}
      aria-label={t("handover.rowLabel", { code })}
      className={`flex scroll-mt-24 flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)] sm:flex-row ${
        highlighted ? "border-2 border-brand-800 ring-4 ring-brand-100" : "border border-[#EEEDEB]"
      }`}
    >
      <div
        className={`flex shrink-0 items-center gap-x-3 gap-y-0.5 px-4 py-3 sm:w-[116px] sm:flex-col sm:justify-center sm:px-2 sm:py-3.5 ${
          delivery ? "bg-info-50 text-info-900" : "bg-brand-50 text-brand-900"
        }`}
      >
        <span className="text-[26px] font-extrabold tracking-[-0.02em]">{formatClock(time)}</span>
        <span className="text-xs font-bold">{t(delivery ? "handover.courierComes" : "handover.restaurantComes")}</span>
        <span className="text-xs font-semibold text-neutral-600">{relativeTimeText(time, now, t)}</span>
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-3.5 px-4 py-4 sm:px-5">
        <OrderImage logoUrl={order.party_logo_url} className="h-11 w-11 shrink-0 self-start rounded-xl sm:self-center" />
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/orders/${order.id}`}
              className="text-lg font-extrabold tracking-[0.02em] text-neutral-900 hover:underline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
            >
              {code}
            </Link>
            {delivery ? (
              <span className="inline-flex h-[26px] items-center gap-1.5 rounded-full bg-info-100 px-2.5 text-xs font-extrabold text-info-800">
                <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                {t("handover.method.delivery")}
              </span>
            ) : (
              <span className="inline-flex h-[26px] items-center gap-1.5 rounded-full bg-brand-50 px-2.5 text-xs font-extrabold text-brand-800">
                <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                {t("handover.method.pickup")}
              </span>
            )}
            {order.prepared_at && (
              <span className="inline-flex h-[26px] items-center gap-1 rounded-full bg-brand-100 px-2.5 text-xs font-extrabold text-brand-900">
                <Check className="h-[13px] w-[13px]" aria-hidden="true" />
                {t("handover.readyAt", { time: formatClock(order.prepared_at) })}
              </span>
            )}
          </div>
          <p className="text-sm text-neutral-700">
            <b className="font-bold">{order.business_name}</b>
            {order.party_phone && (
              <>
                {" · "}
                <a href={`tel:${order.party_phone}`} className="font-bold text-brand-800 hover:underline">
                  {order.party_phone}
                </a>
              </>
            )}
          </p>
          <p className="text-[13px] text-neutral-600">
            {productsSummary(order, t)} · {t("orders.itemCount", { count: lines.length })} ·{" "}
            <b className="font-bold text-brand-800">{formatKm(Number(order.total), i18n.language)}</b>
          </p>
          {delivery && courier && (
            <p className="inline-flex flex-wrap items-center gap-x-1.5 text-[13px] font-bold text-info-800">
              <Bike className="h-3.5 w-3.5" aria-hidden="true" />
              {courier.courier_name}
              {courier.courier_phone && (
                <>
                  {" · "}
                  <a href={`tel:${courier.courier_phone}`} className="text-brand-800 hover:underline">
                    {courier.courier_phone}
                  </a>
                </>
              )}
            </p>
          )}
          {delivery && (
            <p className="text-[13px] text-neutral-600">
              {courier
                ? courier.estimated_pickup_at
                  ? t("handover.courierAssignedAt", { time: formatClock(courier.estimated_pickup_at) })
                  : t("handover.courierAssigned")
                : t("handover.waitingForCourier")}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-col justify-center gap-2 border-t border-neutral-100 px-4 py-4 sm:w-[230px] sm:border-t-0 sm:border-l sm:px-5">
        {delivery ? (
          <p className="text-center text-[13px] font-semibold text-info-800">{t("handover.courierTakes")}</p>
        ) : (
          <button
            type="button"
            onClick={() => onHandover(order)}
            aria-label={t("handover.handOverLabel", { code })}
            className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-brand-800 px-[22px] text-[15px] font-extrabold whitespace-nowrap text-white transition-colors hover:bg-brand-900 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
          >
            <HandHelping className="h-[18px] w-[18px]" aria-hidden="true" />
            {t("handover.handOver")}
          </button>
        )}
      </div>
    </article>
  );
}

export default HandoverRow;
