import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Info, Loader2, ShoppingBag, Truck } from "lucide-react";
import CartSection, { CART_NOTE } from "./CartSection.js";
import ChoiceCard from "./ChoiceCard.js";
import TimeSlots from "./TimeSlots.js";
import { formatKm } from "../dashboard/OfferCard.js";
import type { CartDelivery, DeliveryMode, FulfilmentMethod } from "../../types/index.js";

interface CartMethodSectionProps {
  method: FulfilmentMethod;
  onMethod: (method: FulfilmentMethod) => void;
  // Today's pickup hours (null: closed today; the whole day when the store has no weekly hours).
  hours: { open: string; close: string } | null;
  // The store has weekly pickup hours (otherwise no hours are shown).
  hasHours: boolean;
  pickupSlots: string[];
  pickupTime: string | null;
  onPickupTime: (slot: string) => void;
  // The store offers delivery (otherwise there is no delivery card).
  deliveryOffered: boolean;
  delivery: CartDelivery | null;
  deliveryLoading: boolean;
  deliveryFailed: boolean;
  deliveryMode: DeliveryMode;
  onDeliveryMode: (mode: DeliveryMode) => void;
  deliverySlots: string[];
  deliveryTime: string | null;
  onDeliveryTime: (slot: string) => void;
  // The restaurant's address ("Titova 20, Sarajevo").
  address: string;
}

// Step 1 of the cart (design/cart/): pickup at the store today at a time slot, or delivery (when
// the store offers it), standard or scheduled for a slot today, to the restaurant's address with
// the courier paid in cash.
function CartMethodSection(props: CartMethodSectionProps) {
  const { t, i18n } = useTranslation();
  const { method, delivery, deliveryLoading, deliveryFailed, deliveryMode } = props;
  const price = delivery?.available ? formatKm(Number(delivery.price ?? 0), i18n.language) : null;
  const range = delivery?.available ? delivery.standard_minutes : undefined;
  const pickupPossible = props.pickupSlots.length > 0;

  const deliverySubtitle = deliveryLoading && !delivery
    ? t("cart.method.deliveryChecking")
    : price
      ? t("cart.method.deliveryPrice", { price })
      : t("cart.method.deliveryUnavailable");

  const note = (text: string, testId: string) => (
    <p data-testid={testId} className={CART_NOTE}>
      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      {text}
    </p>
  );

  return (
    <CartSection step={1} title={t("cart.steps.method")} id="cart-method-title">
      <fieldset className="grid grid-cols-2 gap-2.5">
        <legend className="sr-only">{t("cart.method.label")}</legend>
        <ChoiceCard
          name="fulfilment-method"
          value="PICKUP"
          testId="method-pickup"
          checked={method === "PICKUP"}
          disabled={!pickupPossible}
          onChange={() => props.onMethod("PICKUP")}
          icon={ShoppingBag}
          title={t("cart.method.pickup")}
          subtitle={pickupPossible ? t("cart.method.pickupSub") : t("cart.method.pickupNone")}
        />
        {props.deliveryOffered && (
          <ChoiceCard
            name="fulfilment-method"
            value="DELIVERY"
            testId="method-delivery"
            checked={method === "DELIVERY"}
            onChange={() => props.onMethod("DELIVERY")}
            icon={Truck}
            title={t("cart.method.delivery")}
            subtitle={deliverySubtitle}
          />
        )}
      </fieldset>

      {method === "PICKUP" && (
        <TimeSlots
          id="pickup-slots-label"
          label={t("cart.pickup.label")}
          detail={props.hasHours && props.hours ? t("cart.pickup.hours", props.hours) : undefined}
          slots={props.pickupSlots}
          selected={props.pickupTime}
          onSelect={props.onPickupTime}
          empty={note(props.hours ? t("cart.pickup.noneLeft") : t("cart.pickup.closedToday"), "pickup-none")}
        />
      )}

      {method === "DELIVERY" && deliveryLoading && !delivery && (
        <p role="status" className="flex items-center gap-2 text-sm text-neutral-600">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          {t("cart.delivery.checking")}
        </p>
      )}
      {method === "DELIVERY" && deliveryFailed && !delivery && (
        <p className="rounded-xl bg-danger-50 p-3 text-sm text-danger-700">{t("cart.delivery.error")}</p>
      )}
      {method === "DELIVERY" && delivery && !delivery.available && (
        <div data-testid="delivery-unavailable" className={CART_NOTE}>
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p>{t(`cart.delivery.reasons.${delivery.reason ?? "UNAVAILABLE"}`)}</p>
            {delivery.reason === "RESTAURANT_NO_LOCATION" && (
              <Link to="/my-profile#location" className="mt-1 inline-block text-brand-800 underline">
                {t("location.reminderLink")}
              </Link>
            )}
          </div>
        </div>
      )}
      {method === "DELIVERY" && delivery?.available && (
        <div className="flex flex-col gap-3">
          <fieldset className="grid grid-cols-2 gap-2.5">
            <legend className="sr-only">{t("cart.delivery.modeLabel")}</legend>
            <ChoiceCard
              name="delivery-mode"
              value="STANDARD"
              testId="delivery-standard"
              checked={deliveryMode === "STANDARD"}
              onChange={() => props.onDeliveryMode("STANDARD")}
              title={t("cart.delivery.standard")}
              subtitle={range ? t("cart.delivery.standardSub", range) : t("cart.delivery.standardSubNoRange")}
            />
            <ChoiceCard
              name="delivery-mode"
              value="SCHEDULED"
              testId="delivery-scheduled"
              checked={deliveryMode === "SCHEDULED"}
              disabled={props.deliverySlots.length === 0}
              onChange={() => props.onDeliveryMode("SCHEDULED")}
              title={t("cart.delivery.scheduled")}
              subtitle={props.deliverySlots.length > 0 ? t("cart.delivery.scheduledSub") : t("cart.delivery.scheduledNone")}
            />
          </fieldset>
          {deliveryMode === "SCHEDULED" && (
            <TimeSlots
              id="delivery-slots-label"
              label={t("cart.delivery.slotsLabel")}
              detail={props.hasHours && props.hours ? t("cart.delivery.until", { time: props.hours.close }) : undefined}
              slots={props.deliverySlots}
              selected={props.deliveryTime}
              onSelect={props.onDeliveryTime}
            />
          )}
          <p data-testid="delivery-address" className="text-xs text-neutral-600">
            {t("cart.delivery.address", { address: props.address, price })}
          </p>
        </div>
      )}
    </CartSection>
  );
}

export default CartMethodSection;
