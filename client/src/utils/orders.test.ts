import i18n from "../i18n/config.js";
import type { OrderDelivery } from "../types/index.js";
import { deliveryFailureKey, deliveryTotals, deliveryTotalsText, orderPill } from "./orders.js";
import { makeOrder } from "../test/utils.js";

const delivery = (overrides: Partial<OrderDelivery> = {}): OrderDelivery => ({
  status: "FAILED",
  price: "9.10",
  cash_to_collect: "19.10",
  estimated_pickup_at: null,
  estimated_delivery_at: null,
  courier_name: null,
  courier_phone: null,
  tracking_url: null,
  failure_code: null,
  failure_reason: null,
  picked_up_at: null,
  ...overrides,
});

describe("orderPill", () => {
  const t = i18n.getFixedT("bs");
  const failedPill = { label: "Dostava nije uspjela", className: "bg-danger-50 text-danger-700" };

  it("says the delivery failed, before the pickup (Confirmed) and after it (InDelivery)", () => {
    const before = makeOrder({ status: "Confirmed", fulfilment_method: "DELIVERY", delivery: delivery() });
    const after = makeOrder({
      status: "InDelivery",
      fulfilment_method: "DELIVERY",
      delivery: delivery({ picked_up_at: "2030-01-01T10:00:00Z", failure_code: "RECIPIENT_CLOSED" }),
    });
    const cancelled = makeOrder({ status: "Confirmed", fulfilment_method: "DELIVERY", delivery: delivery({ status: "CANCELLED" }) });
    expect(orderPill(t, before)).toEqual(failedPill);
    expect(orderPill(t, after)).toEqual(failedPill);
    expect(orderPill(t, cancelled)).toEqual(failedPill);
  });

  it("keeps the stored status otherwise, also once the order is closed", () => {
    const live = makeOrder({ status: "InDelivery", fulfilment_method: "DELIVERY", delivery: delivery({ status: "PICKED_UP" }) });
    expect(orderPill(t, live).label).toBe(t("orderStatus.InDelivery"));
    const closed = makeOrder({ status: "Cancelled", fulfilment_method: "DELIVERY", delivery: delivery() });
    expect(orderPill(t, closed).label).toBe(t("orderStatus.Cancelled"));
    expect(orderPill(t, makeOrder({ status: "Confirmed" })).label).toBe(t("orderStatus.Confirmed"));
  });
});

describe("deliveryTotals", () => {
  const t = i18n.getFixedT("bs");
  const base = { fulfilment_method: "DELIVERY" as const, total: "10.00", delivery_fee_estimate: "3.20" };

  it("uses the estimate until the delivery service sets the price", () => {
    const pending = deliveryTotals(makeOrder({ ...base, status: "Pending", delivery: null }))!;
    expect(pending).toEqual({ goods: 10, fee: 3.2, final: false, total: 13.2 });
    expect(deliveryTotalsText(pending, t, "bs")).toBe("Proizvodi 10,00 KM · Dostava 3,20 KM (okvirno) · Ukupno 13,20 KM");
    const accepted = deliveryTotals(makeOrder({ ...base, status: "Confirmed", delivery: delivery({ status: "COURIER_ASSIGNED", price: "3.50" }) }))!;
    expect(deliveryTotalsText(accepted, t, "bs", false)).toBe("Proizvodi 10,00 KM · Dostava 3,50 KM (konačno)");
  });

  it("is null for a pickup, a closed order and a failed delivery", () => {
    expect(deliveryTotals(makeOrder({ ...base, fulfilment_method: "PICKUP", status: "Confirmed" }))).toBeNull();
    expect(deliveryTotals(makeOrder({ ...base, status: "Cancelled", delivery: null }))).toBeNull();
    expect(deliveryTotals(makeOrder({ ...base, status: "Confirmed", delivery: delivery() }))).toBeNull();
  });
});

describe("deliveryFailureKey", () => {
  it("reads the delivery service's failure codes", () => {
    for (const code of ["NO_COURIER", "OUT_OF_ZONE", "RECIPIENT_CLOSED", "OTHER"] as const) {
      expect(deliveryFailureKey(delivery({ failure_code: code }))).toBe(code);
    }
    expect(deliveryFailureKey(delivery({ status: "CANCELLED", failure_code: "CANCELLED_BY_SERVICE" }))).toBe(
      "CANCELLED_BY_SERVICE",
    );
  });

  it("after the pickup keeps a specific code and otherwise says the courier had the goods", () => {
    const pickedUp = { picked_up_at: "2030-01-01T10:00:00Z" };
    expect(deliveryFailureKey(delivery({ ...pickedUp, failure_code: "RECIPIENT_CLOSED" }))).toBe("RECIPIENT_CLOSED");
    expect(deliveryFailureKey(delivery({ ...pickedUp, failure_code: "OTHER" }))).toBe("afterPickup");
    expect(deliveryFailureKey(delivery(pickedUp))).toBe("afterPickup");
    // A reason that only fits before the pickup never says no courier was available once one had the goods.
    expect(deliveryFailureKey(delivery({ ...pickedUp, failure_code: "NO_COURIER" }))).toBe("afterPickup");
    expect(deliveryFailureKey(delivery({ ...pickedUp, failure_code: "OUT_OF_ZONE" }))).toBe("afterPickup");
  });

  it("keeps our own reasons: an admin's cancel and a delivery that could not be booked", () => {
    expect(deliveryFailureKey(delivery({ status: "CANCELLED", failure_reason: "CANCELLED_BY_ADMIN" }))).toBe("admin");
    expect(deliveryFailureKey(delivery({ price: null, failure_reason: "OUT_OF_ZONE" }))).toBe("OUT_OF_ZONE");
    expect(deliveryFailureKey(delivery({ price: null, failure_reason: "STORE_NO_LOCATION" }))).toBe("other");
    // Rows from before the codes.
    expect(deliveryFailureKey(delivery({ status: "CANCELLED", failure_reason: "CANCELLED_BY_PROVIDER" }))).toBe("cancelled");
    expect(deliveryFailureKey(delivery({ failure_reason: "Courier could not reach the store." }))).toBe("courier");
  });

  it("has a text for every key in both languages", () => {
    const keys = ["admin", "afterPickup", "NO_COURIER", "OUT_OF_ZONE", "CANCELLED_BY_SERVICE", "RECIPIENT_CLOSED", "OTHER", "cancelled", "courier", "other"];
    for (const language of ["bs", "en"]) {
      for (const key of keys) {
        expect(i18n.exists(`orders.delivery.failure.${key}`, { lng: language }), `${language} ${key}`).toBe(true);
      }
    }
  });
});
