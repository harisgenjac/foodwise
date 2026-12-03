import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { AlertTriangle, CalendarX, Check, PackageCheck, ShoppingBag, Timer, Truck, X } from "lucide-react";
import OrderImage from "../order/OrderImage.js";
import ProductImage from "../product/ProductImage.js";
import { OrderStatusPill } from "../storePage/StoreOrdersTab.js";
import { useTooltip } from "../common/InfoTooltip.js";
import { formatOrderCode } from "../../utils/orders.js";
import { formatDotDate } from "../../utils/expiry.js";
import { deliveryModeText, formatClock } from "../../utils/delivery.js";
import { formatNumber } from "../../utils/numbers.js";
import type { Order, OrderItem } from "../../types/index.js";

// The auto-reject chip shows only this close to the deadline.
export const AUTO_REJECT_CHIP_MS = 15 * 60 * 1000;
const THUMBNAILS = 3;

const TOOLTIP_CARD =
  "pointer-events-none absolute top-[calc(100%+8px)] z-40 flex flex-col rounded-[14px] border border-[#EEEDEB] bg-white px-4 py-3.5 text-left text-[13px] leading-normal font-medium text-neutral-900 shadow-[0_16px_40px_rgba(28,25,23,0.18)] transition-opacity duration-150";
const FOCUS_RING = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";
const ACTION_BUTTON = `relative z-[2] inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 text-sm font-bold whitespace-nowrap ${FOCUS_RING}`;

interface StoreOrderCardProps {
  order: Order;
  // Opens the decision dialog: "decide" with every item accepted, "reject" on rejecting the order.
  onDecide: (order: Order, step: "decide" | "reject") => void;
  onComplete: (order: Order) => void;
  onCancelOverdue: (order: Order) => void;
}

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
// Whole local days from the pickup day to today (a late pickup is at least one).
const daysLate = (pickupAt: string, now: number) => {
  const start = new Date(pickupAt);
  const today = new Date(now);
  const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.max(Math.round((day(today) - day(start)) / 86400000), 0);
};

// The current time, again every 15 s, for the countdown.
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const intervalId = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(intervalId);
  }, []);
  return now;
}

// One order on the store's Orders page (design/orders/): the restaurant's logo over the whole top
// (as the old OrderCard; the generic order image without one) with the status pill, and top left the
// auto-reject countdown (a Pending order 15 minutes or less from `auto_reject_at`) or "Kasni N dan" (a late confirmed pickup); the title (a stretched link to
// the order, so the whole card opens it), the products' summary and thumbnails (their tooltip lists
// every product), the info rows, and the actions: Odbij / Prihvati while Pending, Označi kao preuzeto
// (and Otkaži when late) for a confirmed pickup, a short note otherwise.
function StoreOrderCard({ order, onDecide, onComplete, onCancelOverdue }: StoreOrderCardProps) {
  const { t, i18n } = useTranslation();
  const now = useNow();
  const code = formatOrderCode(order.code);
  const delivery = order.fulfilment_method === "DELIVERY";

  const dateTime = (value: string) => {
    const date = new Date(value);
    const day = sameDay(date, new Date(now)) ? t("storeOrders.today") : formatDotDate(value);
    return `${day}, ${formatClock(value)}`;
  };
  const amount = (item: OrderItem) => `${formatNumber(Number(item.quantity), i18n.language, 3, 0)} ${item.unit}`;
  const [first, ...rest] = order.items;
  const summary = first
    ? rest.length > 0
      ? t("orders.moreItems", { first: `${first.product_name} ${amount(first)}`, count: rest.length })
      : `${first.product_name} ${amount(first)}`
    : "";

  const deadlineMs = order.status === "Pending" && order.auto_reject_at ? new Date(order.auto_reject_at).getTime() - now : null;
  const showDeadline = deadlineMs !== null && deadlineMs <= AUTO_REJECT_CHIP_MS;
  const late = order.status === "Confirmed" && !delivery && order.is_overdue;

  // When the courier comes for the goods: known only once the store accepts.
  const courierAt = order.delivery?.estimated_pickup_at;
  const timeRow = delivery
    ? { label: t("storeOrders.courierArrival"), value: order.status === "Pending" || !courierAt ? "—" : dateTime(courierAt) }
    : { label: t("storeOrders.pickupTime"), value: dateTime(order.pickup_at) };

  const rows: { key: string; label: string; value: ReactNode }[] = [
    { key: "buyer", label: t("orders.buyer"), value: order.business_name },
    { key: "items", label: t("orders.items"), value: t("orders.itemCount", { count: order.item_count }) },
    {
      key: "total",
      label: t("orders.total"),
      value: <span className="text-brand-800">{formatNumber(Number(order.total), i18n.language, 2)} KM</span>,
    },
    {
      key: "method",
      label: t("storeOrders.method"),
      value: (
        <>
          <span className="inline-flex items-center gap-1.5">
            {delivery ? <Truck className="h-4 w-4" aria-hidden="true" /> : <ShoppingBag className="h-4 w-4" aria-hidden="true" />}
            {delivery ? t("orders.delivery.cardLabel") : t("orders.pickup")}
          </span>
          {/* A delivery's mode: "Standardna dostava" or "Zakazano za 16:00". */}
          {deliveryModeText(order, t) && (
            <span data-testid="order-delivery-mode" className="block text-xs font-medium text-neutral-600">
              {deliveryModeText(order, t)}
            </span>
          )}
        </>
      ),
    },
    { key: "time", label: timeRow.label, value: timeRow.value },
    {
      key: "partial",
      label: t("storeOrders.acceptsPartial"),
      value: order.accept_partial ? <span className="text-brand-800">{t("storeOrders.yes")}</span> : <span className="text-neutral-700">{t("storeOrders.no")}</span>,
    },
  ];

  let actions: ReactNode;
  if (order.status === "Pending") {
    actions = (
      <div className="mt-auto grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onDecide(order, "reject")}
          className={`${ACTION_BUTTON} border border-danger-200 bg-white text-danger-700 hover:bg-danger-50`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
          {t("storeOrders.reject")}
        </button>
        <button type="button" onClick={() => onDecide(order, "decide")} className={`${ACTION_BUTTON} bg-brand-800 text-white hover:bg-brand-900`}>
          <Check className="h-4 w-4" aria-hidden="true" />
          {t("storeOrders.accept")}
        </button>
      </div>
    );
  } else if (order.status === "Confirmed" && !delivery) {
    actions = (
      <div className="mt-auto flex gap-2">
        <button type="button" onClick={() => onComplete(order)} className={`${ACTION_BUTTON} flex-1 bg-brand-800 text-white hover:bg-brand-900`}>
          <PackageCheck className="h-4 w-4" aria-hidden="true" />
          {t("pickups.completeButton")}
        </button>
        {late && (
          <button
            type="button"
            onClick={() => onCancelOverdue(order)}
            className={`${ACTION_BUTTON} border border-danger-200 bg-white text-danger-700 hover:bg-danger-50`}
          >
            <CalendarX className="h-4 w-4" aria-hidden="true" />
            {t("pickups.cancelOverdueButton")}
          </button>
        )}
      </div>
    );
  } else {
    actions = (
      <p data-testid="order-note" className="mt-auto flex h-11 items-center justify-center text-center text-[13px] font-semibold text-neutral-600">
        {statusNote(order, t)}
      </p>
    );
  }

  return (
    <article
      data-testid="order-card"
      className="group relative flex flex-col rounded-[20px] border border-[#EEEDEB] bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)] transition-colors focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-brand-300 hover:border-brand-300 has-[[data-open=true]]:z-20"
    >
      <div className="relative h-32 rounded-t-[20px]">
        <OrderImage
          logoUrl={order.party_logo_url}
          className="h-full w-full rounded-t-[20px]"
          imageClassName="transition-transform duration-500 group-hover:scale-105"
        />
        {showDeadline && <AutoRejectChip order={order} msLeft={deadlineMs} now={now} />}
        {late && (
          <span
            data-testid="order-late"
            className="absolute top-3 left-3 inline-flex h-7 items-center gap-1.5 rounded-full bg-danger-700 px-2.5 text-xs font-extrabold text-white"
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            {t("pickups.overdueDays", { count: Math.max(daysLate(order.pickup_at, now), 1) })}
          </span>
        )}
        <span className="absolute top-3 right-3">
          <OrderStatusPill order={order} />
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-3 px-[18px] pt-4 pb-[18px]">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h3 className="text-[17px] font-extrabold text-neutral-900">
              <Link
                to={`/orders/${order.id}`}
                className="outline-none after:absolute after:inset-0 after:z-[1] after:rounded-[20px] after:content-['']"
              >
                {t("orders.title", { code })}
              </Link>
            </h3>
            <p className="mt-0.5 truncate text-[13px] text-neutral-600">{summary}</p>
          </div>
          <ItemsTooltip order={order} code={code} amount={amount} />
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-[7px] rounded-[14px] bg-neutral-50 px-3.5 py-3 text-sm">
          {rows.map((row) => (
            <div key={row.key} data-testid={`order-row-${row.key}`} className="contents">
              <dt className="text-neutral-600">{row.label}</dt>
              <dd className="min-w-0 truncate text-right font-bold text-neutral-900">{row.value}</dd>
            </div>
          ))}
        </dl>

        {actions}
      </div>
    </article>
  );
}

// The grey line of an order the store has nothing to do on.
function statusNote(order: Order, t: ReturnType<typeof useTranslation>["t"]) {
  const delivery = order.fulfilment_method === "DELIVERY";
  switch (order.status) {
    case "Confirmed":
      return order.delivery && ["FAILED", "CANCELLED"].includes(order.delivery.status)
        ? t("storeOrders.note.deliveryFailed")
        : t("storeOrders.note.waitingCourier");
    case "InDelivery":
      return t("storeOrders.note.courierHasGoods");
    case "Completed":
      return delivery ? t("storeOrders.note.delivered") : t("storeOrders.note.pickedUp");
    case "Rejected":
      return t("storeOrders.note.rejected");
    default:
      return t("storeOrders.note.cancelled");
  }
}

// "⏱ Odbija se za N min" with a tooltip on hover and focus: when the order is rejected and why.
function AutoRejectChip({ order, msLeft, now }: { order: Order; msLeft: number; now: number }) {
  const { t } = useTranslation();
  const { buttonRef, cardId, open, buttonProps } = useTooltip();
  const deadline = new Date(order.auto_reject_at!);
  const time = formatClock(order.auto_reject_at!);
  const title = sameDay(deadline, new Date(now))
    ? t("storeOrders.autoReject.titleToday", { time })
    : t("storeOrders.autoReject.titleDate", { date: formatDotDate(order.auto_reject_at!), time });
  const minutes = Math.max(Math.ceil(msLeft / 60000), 1);

  return (
    <span className="absolute top-3 left-3 z-[3]">
      <button
        ref={buttonRef}
        type="button"
        data-testid="auto-reject-chip"
        {...buttonProps}
        className={`inline-flex h-7 cursor-help items-center gap-1.5 rounded-full bg-accent-700 px-2.5 text-xs font-extrabold text-white ${FOCUS_RING}`}
      >
        <Timer className="h-3.5 w-3.5" aria-hidden="true" />
        {t("storeOrders.autoReject.chip", { count: minutes })}
      </button>
      <span
        id={cardId}
        role="tooltip"
        data-open={open}
        className={`${TOOLTIP_CARD} left-0 w-[min(300px,calc(100vw-48px))] gap-2 ${open ? "visible opacity-100" : "invisible opacity-0"}`}
      >
        <b className="text-sm">{title}</b>
        <span>
          {order.fulfilment_method === "DELIVERY" ? (
            <Trans i18nKey="storeOrders.autoReject.delivery" components={{ b: <b /> }} />
          ) : (
            t("storeOrders.autoReject.pickup")
          )}
        </span>
        <span>{t("storeOrders.autoReject.after")}</span>
      </span>
    </span>
  );
}

// The products' thumbnails (3 and "+N"); hover or focus lists every product with its amount.
function ItemsTooltip({ order, code, amount }: { order: Order; code: string; amount: (item: OrderItem) => string }) {
  const { t } = useTranslation();
  const { buttonRef, cardId, open, buttonProps } = useTooltip();
  const shown = order.items.slice(0, THUMBNAILS);
  const more = order.items.length - shown.length;
  if (shown.length === 0) return null;

  return (
    <span className="relative z-[3] flex shrink-0">
      <button
        ref={buttonRef}
        type="button"
        data-testid="order-items-button"
        aria-label={t("storeOrders.itemsLabel", { code })}
        {...buttonProps}
        className={`flex cursor-help items-center rounded-full p-0.5 ${FOCUS_RING}`}
      >
        {shown.map((item, index) => (
          <ProductImage
            key={item.id}
            imageUrl={item.image_url}
            alt=""
            className={`h-8 w-8 shrink-0 rounded-full border-2 border-white object-cover ${index > 0 ? "-ml-2.5" : ""}`}
          />
        ))}
        {more > 0 && (
          <span className="-ml-1 flex h-8 min-w-8 items-center justify-center rounded-full border-2 border-white bg-neutral-100 px-1 text-xs font-bold text-neutral-700">
            +{more}
          </span>
        )}
      </button>
      <span
        id={cardId}
        role="tooltip"
        data-open={open}
        className={`${TOOLTIP_CARD} right-0 w-[min(260px,calc(100vw-48px))] gap-2.5 ${open ? "visible opacity-100" : "invisible opacity-0"}`}
      >
        <b className="text-sm">{t("storeOrders.itemsTitle", { count: order.items.length })}</b>
        <ul className="flex flex-col gap-2">
          {order.items.map((item) => (
            <li key={item.id} className="flex items-center gap-2.5">
              <ProductImage imageUrl={item.image_url} alt="" className="h-[30px] w-[30px] shrink-0 rounded-full object-cover" />
              <span className="min-w-0 flex-1 truncate font-bold">{item.product_name}</span>
              <span className="text-neutral-600">{amount(item)}</span>
            </li>
          ))}
        </ul>
      </span>
    </span>
  );
}

export default StoreOrderCard;
