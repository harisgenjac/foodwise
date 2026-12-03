import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Check, PackageCheck, SearchX, X } from "lucide-react";
import api from "../api/axios.js";
import { useAuth } from "../context/AuthContext.js";
import { useLiveOrderRefresh } from "../context/LiveEventsContext.js";
import LoadingSpinner from "../components/LoadingSpinner.js";
import Breadcrumbs from "../components/Breadcrumbs.js";
import EmptyState from "../components/product/EmptyState.js";
import PickupConfirmModal from "../components/pickup/PickupConfirmModal.js";
import OrderDecisionModal from "../components/order/OrderDecisionModal.js";
import StoreOrderView from "../components/storeOrderPage/StoreOrderView.js";
import RestaurantOrderView from "../components/orderPage/RestaurantOrderView.js";
import MockCourierPanel from "../components/order/MockCourierPanel.js";
import { DEV_TOOLS } from "../utils/devTools.js";
import { usePickupActions } from "../hooks/usePickupActions.js";
import { deliveryFailedBeforePickup, formatOrderCode } from "../utils/orders.js";
import type { OrderDetails } from "../types/index.js";
import PrepareFirstHint from "../components/preparation/PrepareFirstHint.js";

// The store's big round buttons (design/store-order-details/: Odbij, Prihvati, the pickup buttons).
const ACTION =
  "inline-flex h-[52px] cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-[15px] font-extrabold transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";
const ACTION_REJECT = `${ACTION} border border-danger-200 bg-white text-danger-700 hover:bg-danger-50`;
const ACTION_PRIMARY = `${ACTION} bg-brand-800 text-white hover:bg-brand-900 disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-600 disabled:shadow-none disabled:hover:bg-neutral-200`;

// One order for its store or its restaurant. The restaurant sees RestaurantOrderView
// (design/order-details/), the store StoreOrderView (design/store-order-details/) with its actions.
function OrderDetailsPage() {
  const { user } = useAuth();
  const { id } = useParams();
  const { t } = useTranslation();
  const [order, setOrder] = useState<OrderDetails | null>(null);
  const [loading, setLoading] = useState(true);
  // The decision dialog: "decide" from Prihvati (the whole decision), "reject" from Odbij.
  const [deciding, setDeciding] = useState<"decide" | "reject" | null>(null);
  const isStore = user?.role === "STORE";

  const fetchOrder = useCallback(async () => {
    try {
      const response = await api.get(`/orders/${id}`);
      setOrder(response.data.order);
    } catch (err) {
      console.error("Error fetching order:", err);
      setOrder(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  const pickupActions = usePickupActions(fetchOrder);

  // The other side's decision, the courier's progress: the order is loaded again when it changes.
  useLiveOrderRefresh(fetchOrder, Number(id));

  const listPath = isStore ? "/orders" : "/my-orders";
  const section = { label: t(isStore ? "sidebar.orders" : "sidebar.myOrders"), to: listPath };
  // Each side's page is laid out as its design, in the new pages' font.
  const frame = isStore
    ? "mx-auto flex max-w-[1136px] flex-col gap-6 pb-10 font-jakarta text-neutral-900"
    : "mx-auto flex max-w-[1040px] flex-col gap-5 pb-10 font-jakarta text-neutral-900";

  if (loading) {
    return (
      <div className={frame}>
        <Breadcrumbs items={[section]} />
        <LoadingSpinner />
      </div>
    );
  }

  if (!order) {
    return (
      <div className={frame}>
        <Breadcrumbs items={[section]} />
        <EmptyState
          icon={SearchX}
          title={t("orders.notFoundTitle")}
          subtitle={t("orders.notFoundSubtitle")}
          action={{ to: listPath, label: t("orders.backToList") }}
        />
      </div>
    );
  }

  const code = formatOrderCode(order.code);
  const isPending = order.status === "Pending";
  // A delivery order is completed by the courier's pickup, never by the store.
  const canHandOver = order.status === "Confirmed" && order.fulfilment_method === "PICKUP";
  const deliveryFailed = deliveryFailedBeforePickup(order);
  const handOver = { ...order, business_name: order.restaurant.business_name ?? "" };

  // Development tools only (DEV_TOOLS): the mock provider's courier, above everything.
  const mockCourier = DEV_TOOLS && order.fulfilment_method === "DELIVERY" && order.delivery && (
    <MockCourierPanel orderId={order.id} delivery={order.delivery} onDone={fetchOrder} />
  );

  if (!isStore) {
    return (
      <div className={frame}>
        <Breadcrumbs items={[section, { label: code }]} />
        {mockCourier}
        <RestaurantOrderView order={order} onChanged={fetchOrder} />
      </div>
    );
  }

  return (
    <div className={frame}>
      <Breadcrumbs items={[section, { label: code }]} />
      {mockCourier}

      <StoreOrderView
        order={order}
        actions={
          <>
            {isPending && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button type="button" onClick={() => setDeciding("reject")} className={ACTION_REJECT}>
                  <X className="h-[18px] w-[18px]" aria-hidden="true" />
                  {t("storeOrderPage.reject")}
                </button>
                <button type="button" onClick={() => setDeciding("decide")} className={ACTION_PRIMARY}>
                  <Check className="h-[18px] w-[18px]" aria-hidden="true" />
                  {t("storeOrderPage.accept")}
                </button>
              </div>
            )}
            {deliveryFailed && (
              <p
                data-testid="delivery-failed"
                className="rounded-2xl border border-warning-200 bg-warning-50 p-4 text-sm font-medium text-warning-800"
              >
                {t("orders.deliveryFailed.storeWaiting")}
              </p>
            )}
            {canHandOver && (
              <div className="grid grid-cols-1 gap-3">
                {/* Priprema first: a pickup is handed over once the store marked it ready. */}
                <button
                  type="button"
                  onClick={() => pickupActions.request("complete", handOver)}
                  disabled={!order.prepared_at}
                  aria-describedby={order.prepared_at ? undefined : "prepare-first-hint"}
                  className={ACTION_PRIMARY}
                >
                  <PackageCheck className="h-[18px] w-[18px]" aria-hidden="true" />
                  {t("pickups.completeButton")}
                </button>
                {!order.prepared_at && <PrepareFirstHint order={order} id="prepare-first-hint" className="text-center" />}
              </div>
            )}
          </>
        }
      />

      {pickupActions.pending && (
        <PickupConfirmModal
          {...pickupActions.pending}
          busy={pickupActions.busy}
          onClose={pickupActions.close}
          onConfirm={pickupActions.confirm}
        />
      )}

      {deciding && (
        <OrderDecisionModal
          order={order}
          restaurant={order.restaurant.business_name ?? ""}
          initialStep={deciding}
          onClose={() => setDeciding(null)}
          onDecided={fetchOrder}
          {...(user?.preparation_minutes && { preparationMinutes: user.preparation_minutes })}
        />
      )}
    </div>
  );
}

export default OrderDetailsPage;
