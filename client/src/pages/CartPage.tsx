import { useEffect, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import axios from "axios";
import type { AxiosResponse } from "axios";
import { useTranslation } from "react-i18next";
import { ShoppingCart, Trash2 } from "lucide-react";
import api from "../api/axios.js";
import LoadingSpinner from "../components/LoadingSpinner.js";
import LoadErrorState from "../components/product/LoadErrorState.js";
import EmptyCard from "../components/common/EmptyCard.js";
import ConfirmModal from "../components/common/ConfirmModal.js";
import CartMethodSection from "../components/cart/CartMethodSection.js";
import CartItemsSection from "../components/cart/CartItemsSection.js";
import CartSummarySection from "../components/cart/CartSummarySection.js";
import CartSendBar from "../components/cart/CartSendBar.js";
import CartSentView, { type SentOrder } from "../components/cart/CartSentView.js";
import { cartSaving } from "../components/storePage/StoreCartBar.js";
import { useCart } from "../context/CartContext.js";
import { useAuth } from "../context/AuthContext.js";
import { useCartDelivery } from "../hooks/useCartDelivery.js";
import { useCartAutoFix } from "../hooks/useCartAutoFix.js";
import { isPaused } from "../utils/orderPause.js";
import { todayAt, todayPickupHours, todaySlots } from "../utils/cartTimes.js";
import type { Cart, DeliveryMode, FulfilmentMethod } from "../types/index.js";

// The slots move on with the clock: checked every 30 seconds.
const CLOCK_MS = 30_000;

// The restaurant's cart (/cart, design/cart/): one column of three numbered cards (pickup or
// delivery, the products, the summary) and the send bar. A pickup is today at a slot within the
// store's pickup hours; a delivery is standard (as soon as possible) or scheduled for a slot today.
// After sending, the confirmation replaces the cart (docs/product.md).
function CartPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { cart, status, setCart, refresh } = useCart();
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [sent, setSent] = useState<SentOrder | null>(null);
  const [chosenMethod, setChosenMethod] = useState<FulfilmentMethod>("PICKUP");
  const [pickupTime, setPickupTime] = useState<string | null>(null);
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>("STANDARD");
  const [deliveryTime, setDeliveryTime] = useState<string | null>(null);
  const [acceptPartial, setAcceptPartial] = useState(true);
  const [now, setNow] = useState(() => new Date());
  const fixing = useCartAutoFix(cart, setCart);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), CLOCK_MS);
    return () => window.clearInterval(timer);
  }, []);

  const store = cart?.store ?? null;
  const orderable = cart?.items.filter((line) => !line.flags.unavailable) ?? [];
  const deliveryOffered = Boolean(store?.delivery_enabled);
  const quote = useCartDelivery(deliveryOffered && orderable.length > 0, `${store?.id}:${cart?.totals.total}`);

  // Every /cart call answers the whole cart.
  const change = async (request: () => Promise<AxiosResponse<{ cart: Cart }>>) => {
    setBusy(true);
    try {
      const response = await request();
      setCart(response.data.cart);
      return true;
    } catch (err) {
      console.error(err);
      const data = axios.isAxiosError(err) ? err.response?.data : null;
      toast.error(data?.error || t("cart.updateError"));
      // The cart may have changed meanwhile (another device, the line already gone).
      await refresh();
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <div className="mx-auto w-full max-w-[820px] pb-10 font-jakarta text-neutral-900">
        <CartSentView sent={sent} leftInCart={(cart?.items.length ?? 0) > 0} onBack={() => setSent(null)} />
      </div>
    );
  }

  const header = (
    <div className="flex items-center gap-4">
      <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-800">
        <ShoppingCart className="h-6 w-6" aria-hidden="true" />
      </span>
      <div>
        <h1 className="text-[28px] font-extrabold tracking-[-0.02em]">{t("cart.title")}</h1>
        <p className="mt-1 text-[15px] text-neutral-600">{t("cart.subtitle")}</p>
      </div>
    </div>
  );
  const page = (content: ReactNode) => (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-6 pb-10 font-jakarta text-neutral-900">
      {header}
      <div className="mx-auto flex w-full max-w-[820px] flex-col gap-5">{content}</div>
    </div>
  );

  if (status === "loading") return <LoadingSpinner />;
  if (status === "error" || !cart) return page(<LoadErrorState />);
  if (cart.items.length === 0) {
    return page(
      <EmptyCard
        testId="cart-empty"
        icon={ShoppingCart}
        title={t("cart.empty.title")}
        text={t("cart.empty.subtitle")}
        link={{ label: t("cart.empty.action"), to: "/search" }}
      />,
    );
  }

  // Today's slots; a chosen slot that has passed counts as not chosen.
  const schedule = store?.pickup_schedule ?? null;
  const hours = todayPickupHours(schedule, now);
  const pickupSlots = todaySlots(schedule, { closeIncluded: false, now });
  const deliverySlots = todaySlots(schedule, { closeIncluded: true, now });
  const pickupAt = pickupTime && pickupSlots.includes(pickupTime) ? pickupTime : null;
  const deliveryAt = deliveryTime && deliverySlots.includes(deliveryTime) ? deliveryTime : null;
  // Pickup with no slot left today gives way to delivery when the store offers it.
  const method: FulfilmentMethod =
    deliveryOffered && (chosenMethod === "DELIVERY" || pickupSlots.length === 0) ? "DELIVERY" : "PICKUP";
  const mode: DeliveryMode = deliveryMode === "SCHEDULED" && deliverySlots.length > 0 ? "SCHEDULED" : "STANDARD";
  const delivery = method === "DELIVERY" ? quote.delivery : null;
  const deliveryReady = Boolean(delivery?.available);
  const deliveryPrice = deliveryReady ? Number(delivery?.price ?? 0) : null;
  const range = deliveryReady ? delivery?.standard_minutes : undefined;

  const goods = Number(cart.totals.total);
  const saving = cartSaving(cart);
  const unavailableCount = cart.items.length - orderable.length;

  const choice =
    method === "PICKUP"
      ? pickupAt
        ? t("cart.bar.pickupAt", { time: pickupAt })
        : t("cart.bar.pickupChoose")
      : mode === "SCHEDULED"
        ? deliveryAt
          ? t("cart.bar.scheduledAt", { time: deliveryAt })
          : t("cart.bar.deliveryChoose")
        : range
          ? t("cart.bar.standard", range)
          : t("cart.bar.standardNoRange");

  // The first thing that keeps the order from being sent, for the bar.
  const reason = isPaused(store)
    ? t("cart.bar.reasons.paused")
    : unavailableCount > 0
      ? t("cart.bar.reasons.unavailableItems")
      : method === "PICKUP"
        ? pickupSlots.length === 0
          ? t("cart.bar.reasons.noPickupToday")
          : pickupAt
            ? null
            : t("cart.bar.reasons.pickupTime")
        : delivery && !delivery.available
          ? t("cart.bar.reasons.deliveryUnavailable")
          : mode === "SCHEDULED" && !deliveryAt
            ? t("cart.bar.reasons.deliveryTime")
            : null;
  const waiting = busy || fixing || (method === "DELIVERY" && !deliveryReady);

  const send = async () => {
    if (sending || reason || waiting) return;
    setSending(true);
    try {
      const response = await api.post("/orders", {
        fulfilment_method: method,
        ...(method === "PICKUP" && { pickup_at: todayAt(pickupAt!, now) }),
        ...(method === "DELIVERY" && { delivery_mode: mode }),
        ...(method === "DELIVERY" && mode === "SCHEDULED" && { delivery_time: todayAt(deliveryAt!, now) }),
        accept_partial: acceptPartial,
        items: orderable.map((line) => ({
          product_id: line.product_id,
          quantity: Math.min(Number(line.quantity), Number(line.available_quantity)),
          unit_price: line.unit_price_seen,
        })),
      });
      setSent({ order: response.data.order, changes: response.data.changes, storeName: store?.business_name ?? "" });
      await refresh();
    } catch (err) {
      console.error(err);
      const data = axios.isAxiosError(err) ? err.response?.data : null;
      if (data?.code === "ORDER_NOT_SENT") {
        // The cart lowers the quantities and takes the new prices on its own once it reloads.
        toast.error(t("cart.checkout.notSent"));
        await refresh();
      } else if (data?.code === "DELIVERY_UNAVAILABLE") {
        quote.markUnavailable(data.reason);
        toast.error(data.error || t("cart.checkout.sendError"));
      } else {
        toast.error(data?.error || t("cart.checkout.sendError"));
      }
    } finally {
      setSending(false);
    }
  };

  const address = [user?.address, user?.city].filter(Boolean).join(", ");

  return page(
    <>
      <CartMethodSection
        method={method}
        onMethod={setChosenMethod}
        hours={hours}
        hasHours={schedule !== null}
        pickupSlots={pickupSlots}
        pickupTime={pickupAt}
        onPickupTime={setPickupTime}
        deliveryOffered={deliveryOffered}
        delivery={quote.delivery}
        deliveryLoading={quote.loading}
        deliveryFailed={quote.failed}
        deliveryMode={mode}
        onDeliveryMode={setDeliveryMode}
        deliverySlots={deliverySlots}
        deliveryTime={deliveryAt}
        onDeliveryTime={setDeliveryTime}
        address={address}
      />
      <CartItemsSection
        cart={cart}
        busy={busy}
        onSetQuantity={(productId, quantity) =>
          change(() =>
            quantity <= 0 ? api.delete(`/cart/items/${productId}`) : api.put(`/cart/items/${productId}`, { quantity }),
          )
        }
        onRemove={(productId) => change(() => api.delete(`/cart/items/${productId}`))}
        onRemoveUnavailable={() => change(() => api.delete("/cart/unavailable"))}
        onEmpty={() => setConfirmEmpty(true)}
      />
      <CartSummarySection
        cart={cart}
        count={orderable.length}
        goods={goods}
        deliveryPrice={method === "DELIVERY" ? deliveryPrice : null}
        saving={saving}
        acceptPartial={acceptPartial}
        onAcceptPartial={setAcceptPartial}
      />
      <CartSendBar
        choice={choice}
        total={goods + (method === "DELIVERY" ? (deliveryPrice ?? 0) : 0)}
        saving={saving}
        reason={reason}
        sending={sending}
        waiting={waiting}
        onSend={send}
      />

      {confirmEmpty && (
        <ConfirmModal
          title={t("cart.emptyConfirm.title")}
          message={t("cart.emptyConfirm.message")}
          confirmLabel={t("cart.emptyCart")}
          variant="danger"
          icon={Trash2}
          busy={busy}
          onConfirm={async () => {
            await change(() => api.delete("/cart"));
            setConfirmEmpty(false);
          }}
          onClose={() => setConfirmEmpty(false)}
        />
      )}
    </>,
  );
}

export default CartPage;
