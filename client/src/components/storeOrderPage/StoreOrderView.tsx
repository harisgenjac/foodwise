import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  ArrowRight,
  Bike,
  CalendarDays,
  Car,
  ClipboardList,
  Clock,
  GitFork,
  History,
  PackageCheck,
  Phone,
  Send,
  ShoppingBag,
  Store,
  Truck,
  Utensils,
} from "lucide-react";
import OrderImage from "../order/OrderImage.js";
import SendChangesList from "../order/SendChangesList.js";
import { PAGE_CARD } from "../orderPage/styles.js";
import { formatKm } from "../dashboard/OfferCard.js";
import { BuyerCard, DeadlineChip, DeliveryProgress, FOCUS_RING, HistoryCard, Tile, type ProgressStep } from "./StoreOrderSections.js";
import { deliveryModeText, formatClock } from "../../utils/delivery.js";
import { stepClock } from "../../utils/orderSteps.js";
import { getCategoryIcon, getCategoryTint } from "../../utils/categoryIcons.js";
import { formatNumber } from "../../utils/numbers.js";
import { isReadyForCourier, tileDateTime } from "../../utils/storeOrderPage.js";
import {
  autoRejected,
  changeReasonText,
  deliveryFailureKey,
  formatOrderCode,
  isDropped,
  isReduced,
  lineTotal,
  ORDER_STATUS_STYLES,
  orderStatusLabel,
  orderedLineTotal,
} from "../../utils/orders.js";
import type { OrderDetails, OrderItem } from "../../types/index.js";

interface StoreOrderViewProps {
  order: OrderDetails;
  // The store's actions under the items (Odbij / Prihvati, the pickup buttons, the failed-delivery note).
  actions?: ReactNode;
}

const PILL = "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[13px] font-extrabold whitespace-nowrap";

// The courier's initials ("SM") when there is no photo.
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

// The store's order page (design/store-order-details/): the main card (header, the delivery's note
// and progress, the courier and the tiles, the changes at sending, the items and the actions), then
// "Kupac" and "Historija", both collapsed at first. The restaurant has RestaurantOrderView and the
// admin OrderDetailsView.
function StoreOrderView({ order, actions }: StoreOrderViewProps) {
  const { t, i18n } = useTranslation();
  const money = (value: string | number) => formatKm(Number(value), i18n.language);
  const amount = (quantity: string, unit: string) => `${formatNumber(Number(quantity), i18n.language, 3, 0)} ${unit}`;
  const code = formatOrderCode(order.code);
  const isDelivery = order.fulfilment_method === "DELIVERY";
  const delivery = order.delivery ?? null;
  // No courier is coming any more (failed, or cancelled by the service or an admin).
  const deliveryClosed = delivery?.status === "FAILED" || delivery?.status === "CANCELLED";
  // The delivery's note and progress: an accepted delivery order whose delivery is still on.
  const deliveryLive = isDelivery && !deliveryClosed && ["Confirmed", "InDelivery", "Completed"].includes(order.status);
  const totalChanged = Math.round(Number(order.total) * 100) !== Math.round(Number(order.ordered_total) * 100);

  const pickedUpAt = delivery?.picked_up_at ?? order.steps?.courier_picked_up_at ?? null;
  const deliveredAt = delivery?.delivered_at ?? order.steps?.delivered_at ?? null;
  const assignedAt = delivery?.courier_assigned_at ?? order.steps?.courier_assigned_at ?? null;
  const delivered = order.status === "Completed";
  const pickedUp = delivered || order.status === "InDelivery" || Boolean(pickedUpAt);

  // Priprema: an accepted order the store has not marked ready yet (still at the store).
  const notPrepared = order.status === "Confirmed" && !isReadyForCourier(order) && !pickedUp;
  const notReady = notPrepared ? <> {t("storeOrderPage.note.notReady")}</> : null;

  const note = (() => {
    if (!isDelivery) {
      return notPrepared ? (
        <>
          <b>{t("storeOrderPage.note.pickupComing", { time: formatClock(order.pickup_at) })}</b>
          {notReady}
        </>
      ) : null;
    }
    if (!deliveryLive) return null;
    if (delivered) return <b>{t("storeOrderPage.note.delivered", { time: deliveredAt ? formatClock(deliveredAt) : "–" })}</b>;
    if (pickedUp) {
      return (
        <>
          <b>{t("storeOrderPage.note.pickedUp", { time: pickedUpAt ? formatClock(pickedUpAt) : "–" })}</b>{" "}
          {t("storeOrderPage.note.onTheWay")}
        </>
      );
    }
    if (delivery?.courier_name) {
      const arrival = delivery.estimated_pickup_at ?? order.pickup_at;
      return (
        <>
          <b>{t("storeOrderPage.note.courierComing", { time: formatClock(arrival) })}</b>
          {notReady}
        </>
      );
    }
    return (
      <>
        <b>{t("orders.delivery.status.CREATED")}</b>
        {notReady}
      </>
    );
  })();

  const steps: ProgressStep[] = [
    { key: "accepted", label: t("storeOrderPage.steps.accepted"), time: order.steps?.decided_at ?? order.decided_at ?? null, reached: true },
    { key: "assigned", label: t("storeOrderPage.steps.courierAssigned"), time: assignedAt, reached: Boolean(assignedAt || delivery?.courier_name) || pickedUp },
    { key: "picked", label: t("storeOrderPage.steps.pickedUp"), time: pickedUpAt, reached: pickedUp },
    { key: "delivered", label: t("storeOrderPage.steps.delivered"), time: deliveredAt, reached: delivered },
  ].map((step) => ({ ...step, time: step.time ? stepClock(step.time, t) : null }));

  const vehicle = delivery?.courier_vehicle ?? null;
  const VehicleIcon = vehicle === "CAR" ? Car : Bike;

  return (
    <>
      <section aria-labelledby="store-order-title" className={`${PAGE_CARD} flex flex-col gap-[22px] p-5 sm:p-7`}>
        <div className="flex flex-wrap items-start justify-between gap-[18px]">
          <div className="flex min-w-0 items-start gap-[18px]">
            <OrderImage logoUrl={order.restaurant.logo_url} className="h-14 w-14 shrink-0 rounded-2xl sm:h-[72px] sm:w-[72px]" />
            <div className="flex min-w-0 flex-col items-start gap-1.5">
              <div className="flex flex-wrap gap-2">
                <span data-testid="order-status" className={`${PILL} ${ORDER_STATUS_STYLES[order.status]}`}>
                  {orderStatusLabel(t, order.status, order.fulfilment_method)}
                </span>
                {isDelivery && (
                  <span className={`${PILL} border border-neutral-200 font-bold text-neutral-900`}>
                    <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("storeOrderPage.deliveryPill")}
                  </span>
                )}
                {order.is_partial && <span className={`${PILL} bg-warning-50 text-warning-800`}>{t("orders.partiallyAccepted")}</span>}
              </div>
              <h1 id="store-order-title" className="text-2xl font-extrabold tracking-[-0.02em] break-words text-neutral-900 sm:text-[32px]">
                {t("orders.title", { code })}
              </h1>
              <p className="text-[15px] text-neutral-700">{order.restaurant.business_name}</p>
              <DeadlineChip order={order} />
              {autoRejected(order) && (
                <p data-testid="auto-rejected" className="flex items-center gap-1.5 text-sm font-semibold text-danger-700">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {t("orders.autoReject.rejected")}
                </p>
              )}
            </div>
          </div>
          <div className="ml-auto text-right">
            <p className="text-[13px] text-neutral-600">{t("orders.total")}</p>
            <p data-testid="order-total" className="text-[26px] font-extrabold text-brand-800 sm:text-[30px]">
              {money(order.total)}
            </p>
            {totalChanged && <p className="text-sm text-neutral-600 line-through">{money(order.ordered_total)}</p>}
          </div>
        </div>

        {note && (
          <div data-testid="delivery-note" className="flex flex-wrap items-center gap-3 rounded-2xl bg-brand-50 px-[18px] py-3.5 text-[15px] text-brand-900">
            <Store className="h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="min-w-0 flex-[1_1_260px]">{note}</p>
            {/* Only an order in today's Priprema; a later day's order has the note without it. */}
            {notPrepared && order.in_preparation && (
              <Link
                to={`/packing?order=${order.code}`}
                className={`inline-flex h-11 items-center gap-2 rounded-full bg-brand-800 px-[18px] text-sm font-bold whitespace-nowrap text-white transition-colors hover:bg-brand-900 ${FOCUS_RING}`}
              >
                <ClipboardList className="h-[18px] w-[18px]" aria-hidden="true" />
                {t("packing.openInPreparation")}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        )}
        {isDelivery && deliveryClosed && delivery && (
          <p data-testid="delivery-closed" className="flex items-center gap-3 rounded-2xl bg-danger-50 px-[18px] py-3.5 text-[15px] font-semibold text-danger-700">
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            {t("orders.delivery.failed", { reason: t(`orders.delivery.failure.${deliveryFailureKey(delivery)}`) })}
          </p>
        )}

        {deliveryLive && <DeliveryProgress steps={steps} />}

        <div className="flex flex-col gap-[18px] rounded-2xl bg-neutral-50 px-4 py-[18px] sm:px-5">
          {isDelivery && delivery?.courier_name && (
            <>
              <div data-testid="courier-row" className="flex flex-wrap items-center gap-3">
                {delivery.courier_photo_url ? (
                  <img src={delivery.courier_photo_url} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-info-100 text-base font-extrabold text-info-800"
                  >
                    {initials(delivery.courier_name)}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-neutral-600">{t("orders.delivery.courier")}</p>
                  <p className="text-[15px] font-extrabold text-neutral-900">{delivery.courier_name}</p>
                  {vehicle && (
                    <p className="flex items-center gap-1 text-xs text-neutral-600">
                      <VehicleIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      {t(`orders.delivery.vehicles.${vehicle}`)}
                    </p>
                  )}
                </div>
                {delivery.courier_phone && (
                  <a
                    href={`tel:${delivery.courier_phone}`}
                    aria-label={t("storeOrderPage.callCourier", { name: delivery.courier_name })}
                    className={`inline-flex h-11 items-center gap-1.5 rounded-full border border-brand-800 px-3.5 text-sm font-bold text-brand-800 transition-colors hover:bg-brand-50 ${FOCUS_RING}`}
                  >
                    <Phone className="h-4 w-4" aria-hidden="true" />
                    {t("storeOrderPage.call")}
                  </a>
                )}
              </div>
              <div aria-hidden="true" className="h-px bg-neutral-200" />
            </>
          )}
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
            {isDelivery ? (
              <>
                {order.ready_at && !pickedUp && !deliveryClosed && (
                  <Tile
                    icon={Clock}
                    label={t("storeOrderPage.tiles.readyForCourier")}
                    value={
                      isReadyForCourier(order)
                        ? t("storeOrderPage.tiles.ready")
                        : t("storeOrderPage.tiles.notReady", { time: formatClock(order.ready_at) })
                    }
                  />
                )}
                {deliveryModeText(order, t) && <Tile icon={Truck} label={t("orders.delivery.mode")} value={deliveryModeText(order, t)} />}
                {pickedUpAt && <Tile icon={Bike} label={t("storeOrderPage.tiles.pickedUp")} value={tileDateTime(pickedUpAt)} />}
                {delivery?.delivered_at && (
                  <Tile icon={PackageCheck} label={t("orders.delivery.deliveredAt")} value={tileDateTime(delivery.delivered_at)} />
                )}
              </>
            ) : (
              <>
                <Tile icon={ShoppingBag} label={t("storeOrderPage.tiles.method")} value={t("orders.pickup")} />
                {order.status === "Confirmed" && (
                  <Tile
                    icon={Clock}
                    label={t("storeOrderPage.tiles.readyForPickup")}
                    value={
                      isReadyForCourier(order)
                        ? t("storeOrderPage.tiles.ready")
                        : t("storeOrderPage.tiles.notReady", { time: formatClock(order.pickup_at) })
                    }
                  />
                )}
                <Tile icon={CalendarDays} label={t("storeOrderPage.tiles.pickupTime")} value={tileDateTime(order.pickup_at)} />
                {/* A delivery order the restaurant switched to pickup after the delivery failed. */}
                {delivery && <Tile icon={Truck} label={t("orders.delivery.cardLabel")} value={t("orders.delivery.switchedToPickup")} />}
                {order.picked_up_at && <Tile icon={PackageCheck} label={t("pickups.tabs.completed")} value={tileDateTime(order.picked_up_at)} />}
              </>
            )}
            <Tile icon={Send} label={t("storeOrderPage.tiles.orderedAt")} value={tileDateTime(order.created_at)} />
            <Tile
              icon={GitFork}
              label={t("storeOrderPage.tiles.acceptsPartial")}
              value={order.accept_partial ? t("storeOrderPage.tiles.yes") : t("storeOrderPage.tiles.no")}
            />
          </dl>
        </div>

        <SendChangesList changes={order.send_changes} />

        <ItemsTable order={order} money={money} amount={amount} totalChanged={totalChanged} />

        {actions}
      </section>

      <BuyerCard order={order} icon={Utensils} />
      <HistoryCard order={order} icon={History} />
    </>
  );
}

interface ItemsTableProps {
  order: OrderDetails;
  money: (value: string | number) => string;
  amount: (quantity: string, unit: string) => string;
  totalChanged: boolean;
}

// The items: the category's icon, the product (a link) with its category and the store's reason,
// the quantity ("20 kg → 15 kg" when reduced), the price per unit, the status and the line total; a
// rejected or cancelled line struck through. "Ukupno" at the bottom.
function ItemsTable({ order, money, amount, totalChanged }: ItemsTableProps) {
  const { t } = useTranslation();
  const thumb = (item: OrderItem) => {
    const Icon = getCategoryIcon(item.category);
    return (
      <span aria-hidden="true" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${getCategoryTint(item.category)}`}>
        <Icon className="h-5 w-5" />
      </span>
    );
  };

  return (
    <div role="region" aria-label={t("storeOrderPage.itemsLabel")} tabIndex={0} className={`overflow-x-auto rounded-sm ${FOCUS_RING}`}>
      <table className="w-full min-w-[620px] border-collapse text-sm">
        <thead>
          <tr className="text-left text-xs tracking-[0.04em] text-neutral-600 uppercase">
            <th scope="col" className="py-2 pr-2 font-bold">{t("orders.table.product")}</th>
            <th scope="col" className="p-2 font-bold">{t("orders.table.quantity")}</th>
            <th scope="col" className="p-2 font-bold">{t("orders.table.price")}</th>
            <th scope="col" className="p-2 font-bold">{t("orders.table.status")}</th>
            <th scope="col" className="py-2 pl-2 text-right font-bold">{t("orders.table.total")}</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item) => {
            const dropped = isDropped(item);
            const reason = changeReasonText(item, t);
            return (
              <tr key={item.id} data-testid="order-item" className="border-t border-neutral-100 align-middle">
                <td className="py-3 pr-2">
                  <span className="flex items-center gap-3">
                    {thumb(item)}
                    <span className="min-w-0">
                      <Link
                        to={`/products/${item.product_id}`}
                        className={`block rounded-sm font-bold hover:underline ${FOCUS_RING} ${dropped ? "text-neutral-600 line-through" : "text-neutral-900"}`}
                      >
                        {item.product_name}
                      </Link>
                      <span className="block text-[13px] text-neutral-600">{t(`categories.${item.category}`, { defaultValue: item.category })}</span>
                      {reason && <span className="block text-xs font-semibold text-warning-700">{reason}</span>}
                    </span>
                  </span>
                </td>
                <td className="p-2 font-bold whitespace-nowrap">
                  {isReduced(item) ? (
                    <>
                      <span className="font-normal text-neutral-600 line-through">{amount(item.ordered_quantity, item.unit)}</span>
                      {" → "}
                      <span className="text-neutral-900">{amount(item.quantity, item.unit)}</span>
                    </>
                  ) : (
                    <span className={dropped ? "font-normal text-neutral-600 line-through" : "text-neutral-900"}>
                      {amount(item.ordered_quantity, item.unit)}
                    </span>
                  )}
                </td>
                <td className="p-2 whitespace-nowrap text-neutral-700">
                  {t("storeOrderPage.unitPrice", { price: money(item.unit_price), unit: item.unit })}
                </td>
                <td className="p-2">
                  <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-extrabold whitespace-nowrap ${ORDER_STATUS_STYLES[item.status]}`}>
                    {orderStatusLabel(t, item.status, order.fulfilment_method)}
                  </span>
                </td>
                <td className="py-3 pl-2 text-right font-extrabold whitespace-nowrap tabular-nums text-neutral-900">
                  {dropped ? <span className="text-neutral-600 line-through">{money(orderedLineTotal(item))}</span> : money(lineTotal(item))}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-neutral-200">
            <td colSpan={4} className="py-3.5 font-bold text-neutral-900">{t("orders.total")}</td>
            <td className="py-3.5 text-right whitespace-nowrap">
              {totalChanged && <span className="mr-2 text-sm text-neutral-600 line-through">{money(order.ordered_total)}</span>}
              <span className="text-lg font-extrabold text-brand-800">{money(order.total)}</span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default StoreOrderView;
