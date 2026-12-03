import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import OrderDetailsPage from "./OrderDetailsPage.js";
import {
  apiMock,
  axiosError,
  makeOrderDetails,
  makeOrderItem,
  makeUser,
  renderWithProviders,
  t,
} from "../test/utils.js";
import { formatClock } from "../utils/delivery.js";
import { historyDateTime, tileDateTime } from "../utils/storeOrderPage.js";
import type { OrderDetails, User } from "../types/index.js";

const STORE = makeUser({ id: 2, role: "STORE", business_name: "Market Centar" });
const RESTAURANT = makeUser({ id: 1, role: "RESTAURANT", business_name: "Restoran Ukus" });

// Partly accepted: Piletina 20 → 15 kg (not enough in stock), Mlijeko rejected with a note.
const PARTIAL = makeOrderDetails({
  id: 8,
  status: "Confirmed",
  is_partial: true,
  accepted_count: 1,
  item_count: 2,
  ordered_total: "84.00",
  total: "52.50",
  items: [
    makeOrderItem({
      id: 41,
      product_name: "Piletina",
      quantity: "15",
      ordered_quantity: "20",
      unit_price: "3.50",
      status: "Confirmed",
      change_reason: "NOT_ENOUGH_STOCK",
    }),
    makeOrderItem({
      id: 42,
      product_id: 11,
      product_name: "Mlijeko",
      category: "Dairy",
      unit: "l",
      quantity: "10",
      ordered_quantity: "10",
      unit_price: "1.40",
      status: "Rejected",
      change_reason: "OTHER",
      change_note: "Ambalaža oštećena",
    }),
  ],
  send_changes: [
    { product_id: 12, name: "Hljeb", unit: "kom", kind: "NOT_SENT_SOLD_OUT", requested: 5, sent: 0, old_price: 1, new_price: 1 },
  ],
  history: [
    { id: 1, item_id: null, from_status: null, to_status: "Pending", source: "RESTAURANT", reason: null, created_at: "2030-01-01T08:00:00.000Z", product_name: null },
    { id: 2, item_id: null, from_status: "Pending", to_status: "Confirmed", source: "STORE", reason: null, created_at: "2030-01-01T09:00:00.000Z", product_name: null },
  ],
});

const renderPage = (user: User, order: OrderDetails | Error = PARTIAL) =>
  renderWithProviders(<OrderDetailsPage />, {
    route: "/orders/8",
    path: "/orders/:id",
    user,
    get: { "/orders/8": order instanceof Error ? order : { order } },
  });

const rowOf = (product: string) =>
  screen.getAllByTestId("order-item").find((row) => within(row).queryByText(product))!;
const tileOf = (label: string) =>
  screen.getAllByTestId("order-tile").find((tile) => within(tile).queryByText(label))!;
const openSection = async (name: string) => {
  const button = screen.getByRole("button", { name });
  expect(button).toHaveAttribute("aria-expanded", "false");
  await userEvent.click(button);
  expect(button).toHaveAttribute("aria-expanded", "true");
};

describe("OrderDetailsPage (store)", () => {
  // The store's page (StoreOrderView); the restaurant's page is tested in
  // OrderDetailsPage.restaurant.test.tsx.
  it("shows the code, the changed lines with their reasons and the new total", async () => {
    renderPage(STORE);

    expect(await screen.findByRole("heading", { level: 1, name: t("orders.title", { code: "#K7PM" }) })).toBeInTheDocument();
    expect(screen.getByText(t("orders.partiallyAccepted"))).toBeInTheDocument();
    expect(within(rowOf("Piletina")).getByText("20 kg")).toHaveClass("line-through");
    expect(within(rowOf("Piletina")).getByText("15 kg")).toBeInTheDocument();
    expect(within(rowOf("Piletina")).getByText(t("orders.reasons.NOT_ENOUGH_STOCK"))).toBeInTheDocument();
    expect(within(rowOf("Piletina")).getByText(t("categories.Meat"))).toBeInTheDocument();
    expect(within(rowOf("Piletina")).getByText("3,50 KM / kg")).toBeInTheDocument();
    expect(within(rowOf("Piletina")).getByRole("link", { name: "Piletina" })).toHaveAttribute("href", "/products/10");
    expect(within(rowOf("Mlijeko")).getByText("Mlijeko")).toHaveClass("line-through");
    expect(within(rowOf("Mlijeko")).getByText("Ambalaža oštećena")).toBeInTheDocument();
    // The order's new total (header, Piletina's line 15 kg × 3,50 and the footer), the old one struck through.
    expect(screen.getAllByText("52,50 KM")).toHaveLength(3);
    for (const old of screen.getAllByText("84,00 KM")) expect(old).toHaveClass("line-through");
  });

  it("shows the pickup tiles: method, pickup time, ordered and partial", async () => {
    renderPage(STORE);
    await screen.findByRole("heading", { level: 1 });
    expect(within(tileOf(t("storeOrderPage.tiles.method"))).getByText(t("orders.pickup"))).toBeInTheDocument();
    expect(within(tileOf(t("storeOrderPage.tiles.pickupTime"))).getByText(tileDateTime(PARTIAL.pickup_at))).toBeInTheDocument();
    expect(within(tileOf(t("storeOrderPage.tiles.orderedAt"))).getByText(tileDateTime(PARTIAL.created_at))).toBeInTheDocument();
    expect(within(tileOf(t("storeOrderPage.tiles.acceptsPartial"))).getByText(t("storeOrderPage.tiles.yes"))).toBeInTheDocument();
    // Not marked ready in Priprema: Ne (pickup time), and the note says so. A later day's order (not
    // in today's Priprema) has no button to Priprema.
    expect(
      within(tileOf(t("storeOrderPage.tiles.readyForPickup"))).getByText(
        t("storeOrderPage.tiles.notReady", { time: formatClock(PARTIAL.pickup_at) }),
      ),
    ).toBeInTheDocument();
    const note = screen.getByTestId("delivery-note");
    expect(note).toHaveTextContent(t("storeOrderPage.note.pickupComing", { time: formatClock(PARTIAL.pickup_at) }));
    expect(note).toHaveTextContent(t("storeOrderPage.note.notReady"));
    expect(within(note).queryByRole("link")).not.toBeInTheDocument();
    // A pickup order has no delivery progress.
    expect(screen.queryByTestId("delivery-progress")).not.toBeInTheDocument();
  });

  it("opens today's unprepared order in Priprema, and shows Da once it is ready", async () => {
    const { unmount } = renderPage(STORE, { ...PARTIAL, in_preparation: true });
    const note = await screen.findByTestId("delivery-note");
    expect(within(note).getByRole("link", { name: t("packing.openInPreparation") })).toHaveAttribute("href", "/packing?order=K7PM");
    unmount();

    renderPage(STORE, { ...PARTIAL, in_preparation: true, prepared_at: "2030-01-01T09:30:00.000Z" });
    await screen.findByRole("heading", { level: 1 });
    expect(within(tileOf(t("storeOrderPage.tiles.readyForPickup"))).getByText(t("storeOrderPage.tiles.ready"))).toBeInTheDocument();
    expect(screen.queryByTestId("delivery-note")).not.toBeInTheDocument();
  });

  it("shows the store's Priprema steps in Historija", async () => {
    renderPage(STORE, {
      ...PARTIAL,
      prepared_at: "2030-01-01T09:30:00.000Z",
      history: [
        ...PARTIAL.history,
        { id: 3, item_id: null, from_status: "Confirmed", to_status: "Prepared", source: "STORE", reason: null, created_at: "2030-01-01T09:20:00.000Z", product_name: null },
        { id: 4, item_id: null, from_status: "Confirmed", to_status: "Unprepared", source: "STORE", reason: null, created_at: "2030-01-01T09:25:00.000Z", product_name: null },
        { id: 5, item_id: null, from_status: "Confirmed", to_status: "Prepared", source: "STORE", reason: null, created_at: "2030-01-01T09:30:00.000Z", product_name: null },
      ],
    });
    await screen.findByRole("heading", { level: 1 });
    await openSection(t("orders.history.title"));
    expect(screen.getAllByText(t("storeOrderPage.history.prepared"))).toHaveLength(2);
    expect(screen.getByText(t("storeOrderPage.history.unprepared"))).toBeInTheDocument();
  });

  it("lists the changes made at sending", async () => {
    renderPage(STORE);
    expect(await screen.findByText(t("orders.sendChangesTitle"))).toBeInTheDocument();
    expect(screen.getByText(/Hljeb/)).toBeInTheDocument();
  });

  it("keeps Kupac closed until it is opened, then shows the restaurant with its phone", async () => {
    renderPage(STORE);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.getByText("Ferhadija 2, Sarajevo")).not.toBeVisible();
    await openSection(t("orders.buyer"));
    expect(screen.getByText("Ferhadija 2, Sarajevo")).toBeVisible();
    expect(screen.getByRole("link", { name: "061 222 333" })).toHaveAttribute("href", "tel:061 222 333");
    expect(screen.queryByText("Titova 1, Sarajevo")).not.toBeInTheDocument();
    expect(screen.queryAllByRole("link").filter((link) => link.getAttribute("href")?.startsWith("/stores/"))).toEqual([]);
  });

  it("keeps Historija closed until it is opened, then tells it in the store's words", async () => {
    renderPage(STORE);
    await screen.findByRole("heading", { level: 1 });
    const created = screen.getByText(t("orders.history.created", { who: t("orders.history.sources.RESTAURANT") }));
    expect(created).not.toBeVisible();
    await openSection(t("orders.history.title"));
    expect(created).toBeVisible();
    expect(screen.getAllByTestId("order-history")).toHaveLength(2);
    expect(screen.getByText(t("storeOrderPage.history.acceptedPartly"))).toBeInTheDocument();
    expect(screen.getByText(historyDateTime("2030-01-01T09:00:00.000Z"))).toBeInTheDocument();
    expect(screen.queryByTestId("history-waiting")).not.toBeInTheDocument();
  });

  it("lets the store hand over an accepted order once it is marked ready", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Order marked as picked up." } });
    renderPage(STORE, { ...PARTIAL, prepared_at: "2030-01-01T09:30:00.000Z" });

    await screen.findByRole("heading", { level: 1 });
    await userEvent.click(screen.getByRole("button", { name: t("pickups.completeButton") }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: t("pickups.confirmCompleteButton") }));
    expect(apiMock.post).toHaveBeenCalledWith("/orders/8/complete");
  });

  it("offers only the hand-over for an accepted pickup, disabled until it is marked ready in Priprema", async () => {
    renderPage(STORE, { ...PARTIAL, in_preparation: true });
    const button = await screen.findByRole("button", { name: t("pickups.completeButton") });
    expect(button).toBeDisabled();
    const hint = screen.getByTestId("prepare-first");
    expect(button).toHaveAttribute("aria-describedby", hint.id);
    expect(hint).toHaveTextContent(t("packing.prepareFirst"));
    expect(within(hint).getByRole("link", { name: t("packing.openInPreparation") })).toHaveAttribute("href", "/packing?order=K7PM");
    expect(screen.queryByRole("button", { name: t("orders.cancelButton") })).not.toBeInTheDocument();
  });

  it("shows the automatic cancellation of a missed pickup with its reason in Historija", async () => {
    renderPage(STORE, {
      ...PARTIAL,
      status: "Cancelled",
      history: [
        ...PARTIAL.history,
        {
          id: 3,
          item_id: null,
          from_status: "Confirmed",
          to_status: "Cancelled",
          source: "SYSTEM",
          reason: "Not picked up by the end of the pickup day.",
          created_at: "2030-01-02T23:00:00.000Z",
          product_name: null,
        },
      ],
    });
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("button", { name: t("pickups.completeButton") })).not.toBeInTheDocument();
    await openSection(t("orders.history.title"));
    const last = screen.getAllByTestId("order-history").at(-1)!;
    expect(last).toHaveTextContent(t("storeOrderPage.history.cancelled.SYSTEM"));
    expect(last).toHaveTextContent("Nije preuzeto do kraja dana preuzimanja.");
  });

  it("opens the whole decision from Prihvati, and rejecting the order from Odbij", async () => {
    const pending = makeOrderDetails({ id: 8 });
    const { unmount } = renderPage(STORE, pending);
    expect(screen.queryByRole("button", { name: t("orders.decideButton") })).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: t("storeOrderPage.accept") }));
    expect(screen.getByRole("heading", { name: t("orders.decision.title", { code: "#K7PM" }) })).toBeInTheDocument();
    unmount();

    renderPage(STORE, pending);
    await userEvent.click(await screen.findByRole("button", { name: t("storeOrderPage.reject") }));
    expect(screen.getByRole("heading", { name: t("orders.decision.rejectTitle", { code: "#K7PM" }) })).toBeInTheDocument();
  });

  it("has no decision buttons once the order is decided", async () => {
    renderPage(STORE);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("button", { name: t("storeOrderPage.accept") })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("storeOrderPage.reject") })).not.toBeInTheDocument();
  });

  describe("the answer deadline", () => {
    beforeEach(() => {
      // Midday, so a deadline an hour later is still today.
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(2030, 0, 1, 12, 0));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("says when the order is rejected today, explains it on focus and waits in the history", async () => {
      const deadline = new Date(2030, 0, 1, 13, 0).toISOString();
      renderPage(STORE, makeOrderDetails({ id: 8, auto_reject_at: deadline }));
      const chip = await screen.findByTestId("answer-deadline");
      expect(chip).toHaveTextContent(t("storeOrders.autoReject.titleToday", { time: "13:00" }));

      const tooltip = document.getElementById(chip.getAttribute("aria-describedby")!)!;
      expect(tooltip).toHaveAttribute("role", "tooltip");
      expect(tooltip).toHaveAttribute("data-open", "false");
      act(() => chip.focus());
      expect(tooltip).toHaveAttribute("data-open", "true");
      expect(tooltip).toHaveTextContent(t("storeOrderPage.deadlineTitle"));
      expect(tooltip).toHaveTextContent(t("storeOrders.autoReject.pickup"));

      await openSection(t("orders.history.title"));
      expect(screen.getByTestId("history-waiting")).toHaveTextContent(
        t("storeOrderPage.history.awaitingUntil", { when: historyDateTime(deadline) }),
      );
    });

    it("gives the date when the deadline is not today", async () => {
      const deadline = new Date(2030, 0, 2, 9, 30).toISOString();
      renderPage(STORE, makeOrderDetails({ id: 8, auto_reject_at: deadline }));
      expect(await screen.findByTestId("answer-deadline")).toHaveTextContent(
        t("storeOrders.autoReject.titleDate", { date: "02.01.2030.", time: "09:30" }),
      );
    });
  });

  it("shows no deadline for a decided order", async () => {
    renderPage(STORE, { ...PARTIAL, auto_reject_at: "2030-01-01T10:00:00.000Z" });
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByTestId("answer-deadline")).not.toBeInTheDocument();
  });

  it("says when the order was rejected automatically", async () => {
    const rejected = makeOrderDetails({
      id: 8,
      status: "Rejected",
      items: [makeOrderItem({ status: "Rejected" })],
      history: [
        { id: 1, item_id: null, from_status: null, to_status: "Pending", source: "RESTAURANT", reason: null, created_at: "2030-01-01T08:00:00.000Z", product_name: null },
        { id: 2, item_id: null, from_status: "Pending", to_status: "Rejected", source: "SYSTEM", reason: null, created_at: "2030-01-01T08:15:00.000Z", product_name: null },
      ],
    });
    renderPage(STORE, rejected);
    expect(await screen.findByTestId("auto-rejected")).toHaveTextContent(t("orders.autoReject.rejected"));
    expect(screen.getByText(t("storeOrderPage.history.autoRejected"))).toBeInTheDocument();
  });

  it("says nothing of an automatic rejection when the store rejected", async () => {
    const rejected = makeOrderDetails({
      id: 8,
      status: "Rejected",
      items: [makeOrderItem({ status: "Rejected" })],
      history: [
        { id: 2, item_id: null, from_status: "Pending", to_status: "Rejected", source: "STORE", reason: null, created_at: "2030-01-01T08:15:00.000Z", product_name: null },
      ],
    });
    renderPage(STORE, rejected);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByTestId("auto-rejected")).not.toBeInTheDocument();
    expect(screen.getByText(t("storeOrderPage.history.rejected"))).toBeInTheDocument();
  });

  it("says the order was not found for anyone else", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderPage(RESTAURANT, axiosError(404, "Order not found."));
    expect(await screen.findByText(t("orders.notFoundTitle"))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t("orders.backToList") })).toHaveAttribute("href", "/my-orders");
  });
});

describe("OrderDetailsPage delivery (store)", () => {
  const READY_AT = "2026-11-16T12:00:00.000Z";
  const delivered = (delivery: OrderDetails["delivery"], overrides: Partial<OrderDetails> = {}) =>
    ({
      ...PARTIAL,
      fulfilment_method: "DELIVERY",
      delivery_mode: "STANDARD",
      delivery_address: "Butmirska cesta 2, Sarajevo",
      delivery_fee_estimate: "9.10",
      delivery_estimated_at: "2026-11-16T12:36:00.000Z",
      decided_at: "2026-11-16T11:24:00.000Z",
      ready_at: READY_AT,
      delivery,
      ...overrides,
    }) as OrderDetails;

  const booked = {
    status: "CREATED",
    price: "9.40",
    cash_to_collect: "61.90",
    estimated_pickup_at: "2026-11-16T12:05:00.000Z",
    estimated_delivery_at: "2026-11-16T12:36:00.000Z",
    courier_name: null,
    courier_phone: null,
    tracking_url: null,
    failure_reason: null,
    picked_up_at: null,
    delivered_at: null,
  } as const;
  const assigned = {
    ...booked,
    status: "COURIER_ASSIGNED",
    courier_name: "Selma Mehmedović",
    courier_phone: "+38761000000",
    courier_vehicle: "BICYCLE",
    courier_assigned_at: "2026-11-16T11:31:00.000Z",
  } as const;
  const pickedUp = { ...assigned, status: "PICKED_UP", picked_up_at: "2026-11-16T11:56:00.000Z" } as const;

  const stepStates = () => screen.getAllByTestId("progress-step").map((step) => step.getAttribute("data-state"));
  const currentStep = () => screen.getAllByTestId("progress-step").find((step) => step.getAttribute("aria-current") === "step");

  it("hides the delivery address, price, cash and arrival from the store", async () => {
    renderPage(STORE, delivered(assigned));
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByText("Butmirska cesta 2, Sarajevo")).not.toBeInTheDocument();
    expect(screen.queryByText(/9,40 KM|9\.40 KM|9,10 KM/)).not.toBeInTheDocument();
    expect(screen.queryByText(/61,90 KM|61\.90 KM/)).not.toBeInTheDocument();
    expect(screen.queryByText(t("orders.delivery.finalFee"))).not.toBeInTheDocument();
    expect(screen.queryByText(t("orders.delivery.cash"))).not.toBeInTheDocument();
    expect(screen.queryByText(t("orders.delivery.estimated"))).not.toBeInTheDocument();
    expect(screen.queryByText(t("orders.delivery.address"))).not.toBeInTheDocument();
  });

  it("says the delivery is booked until a courier is assigned, with Spremno za kurira as Ne (ready time)", async () => {
    renderPage(STORE, delivered(booked));
    expect(await screen.findByTestId("delivery-note")).toHaveTextContent(t("orders.delivery.status.CREATED"));
    expect(screen.getByText(t("storeOrderPage.deliveryPill"))).toBeInTheDocument();
    expect(stepStates()).toEqual(["done", "upcoming", "upcoming", "upcoming"]);
    expect(currentStep()).toHaveTextContent(t("storeOrderPage.steps.accepted"));
    expect(screen.getByRole("list", { name: t("storeOrderPage.steps.label") })).toBeInTheDocument();
    expect(
      within(tileOf(t("storeOrderPage.tiles.readyForCourier"))).getByText(
        t("storeOrderPage.tiles.notReady", { time: formatClock(READY_AT) }),
      ),
    ).toBeInTheDocument();
    expect(within(tileOf(t("orders.delivery.mode"))).getByText(t("orders.delivery.standard"))).toBeInTheDocument();
    expect(screen.queryByTestId("courier-row")).not.toBeInTheDocument();
    expect(screen.getByTestId("delivery-note")).toHaveTextContent(t("storeOrderPage.note.notReady"));
    // A delivery order is completed by the courier.
    expect(screen.queryByRole("button", { name: t("pickups.completeButton") })).not.toBeInTheDocument();
  });

  it("shows the assigned courier with the vehicle and a call link, and when the courier arrives", async () => {
    renderPage(STORE, delivered(assigned));
    expect(await screen.findByTestId("delivery-note")).toHaveTextContent(
      t("storeOrderPage.note.courierComing", { time: formatClock(assigned.estimated_pickup_at) }),
    );
    const courier = screen.getByTestId("courier-row");
    expect(courier).toHaveTextContent("Selma Mehmedović");
    expect(courier).toHaveTextContent(t("orders.delivery.vehicles.BICYCLE"));
    expect(within(courier).getByRole("link", { name: t("storeOrderPage.callCourier", { name: "Selma Mehmedović" }) })).toHaveAttribute(
      "href",
      "tel:+38761000000",
    );
    expect(stepStates()).toEqual(["done", "done", "upcoming", "upcoming"]);
    expect(currentStep()).toHaveTextContent(t("storeOrderPage.steps.courierAssigned"));
    expect(currentStep()).toHaveTextContent(formatClock(assigned.courier_assigned_at));

    await openSection(t("orders.history.title"));
    expect(screen.getByText(t("storeOrderPage.history.courierAssigned", { name: "Selma Mehmedović" }))).toBeInTheDocument();
  });

  it("says the delivery is not ready yet, links to Priprema, and shows Da once it is marked ready", async () => {
    const { unmount } = renderPage(STORE, delivered(assigned, { in_preparation: true }));
    const note = await screen.findByTestId("delivery-note");
    expect(note).toHaveTextContent(t("storeOrderPage.note.notReady"));
    expect(within(note).getByRole("link", { name: t("packing.openInPreparation") })).toHaveAttribute("href", "/packing?order=K7PM");
    unmount();

    renderPage(STORE, delivered(assigned, { in_preparation: true, prepared_at: "2026-11-16T11:40:00.000Z" }));
    const ready = await screen.findByTestId("delivery-note");
    expect(ready).not.toHaveTextContent(t("storeOrderPage.note.notReady"));
    expect(within(ready).queryByRole("link")).not.toBeInTheDocument();
    expect(within(tileOf(t("storeOrderPage.tiles.readyForCourier"))).getByText(t("storeOrderPage.tiles.ready"))).toBeInTheDocument();
  });

  it("says the courier has the goods, then that the order was delivered", async () => {
    const { unmount } = renderPage(STORE, delivered(pickedUp, { status: "InDelivery" }));
    expect(await screen.findByTestId("order-status")).toHaveTextContent(t("orderStatus.InDelivery"));
    expect(screen.getByTestId("delivery-note")).toHaveTextContent(t("storeOrderPage.note.pickedUp", { time: formatClock(pickedUp.picked_up_at) }));
    expect(screen.getByTestId("delivery-note")).toHaveTextContent(t("storeOrderPage.note.onTheWay"));
    expect(stepStates()).toEqual(["done", "done", "done", "upcoming"]);
    expect(within(tileOf(t("storeOrderPage.tiles.pickedUp"))).getByText(tileDateTime(pickedUp.picked_up_at))).toBeInTheDocument();
    // Once the courier has the goods, the ready tile is gone.
    expect(screen.queryByText(t("storeOrderPage.tiles.readyForCourier"))).not.toBeInTheDocument();
    unmount();

    const deliveredAt = "2026-11-16T12:30:00.000Z";
    renderPage(STORE, delivered({ ...pickedUp, status: "DELIVERED", delivered_at: deliveredAt }, { status: "Completed" }));
    expect(await screen.findByTestId("order-status")).toHaveTextContent(t("orders.statusDelivered"));
    expect(screen.getByTestId("delivery-note")).toHaveTextContent(t("storeOrderPage.note.delivered", { time: formatClock(deliveredAt) }));
    expect(stepStates()).toEqual(["done", "done", "done", "done"]);
    expect(currentStep()).toHaveTextContent(t("storeOrderPage.steps.delivered"));
    expect(within(tileOf(t("orders.delivery.deliveredAt"))).getByText(tileDateTime(deliveredAt))).toBeInTheDocument();
  });

  it("shows only the deadline for a Pending delivery order: no note and no progress", async () => {
    renderPage(STORE, delivered(null, { status: "Pending", auto_reject_at: "2030-01-01T10:00:00.000Z", ready_at: null }));
    expect(await screen.findByTestId("answer-deadline")).toBeInTheDocument();
    expect(screen.queryByTestId("delivery-note")).not.toBeInTheDocument();
    expect(screen.queryByTestId("delivery-progress")).not.toBeInTheDocument();
  });

  it("says why the delivery failed, without progress, and that the restaurant chooses", async () => {
    renderPage(STORE, delivered({ ...booked, status: "FAILED", price: null, cash_to_collect: null, failure_reason: "OUT_OF_ZONE" }));
    expect(
      await screen.findByText(t("orders.delivery.failed", { reason: t("orders.delivery.failure.OUT_OF_ZONE") })),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("delivery-progress")).not.toBeInTheDocument();
    expect(screen.queryByTestId("delivery-note")).not.toBeInTheDocument();
    expect(screen.getByText(t("orders.deliveryFailed.storeWaiting"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("pickups.completeButton") })).not.toBeInTheDocument();
  });

  it("shows a delivery switched to pickup as a pickup with the note", async () => {
    renderPage(STORE, delivered({ ...booked, status: "FAILED", failure_reason: "OUT_OF_ZONE" }, { fulfilment_method: "PICKUP" }));
    expect(await screen.findByText(t("orders.delivery.switchedToPickup"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("pickups.completeButton") })).toBeInTheDocument();
  });

  it("plays the mock courier in development", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Courier step simulated." } });
    renderPage(STORE, delivered(assigned));
    const panel = await screen.findByTestId("mock-courier");
    expect(within(panel).queryByRole("button", { name: t("orders.mockCourier.steps.courier_assigned") })).not.toBeInTheDocument();
    await userEvent.click(within(panel).getByRole("button", { name: t("orders.mockCourier.steps.picked_up") }));
    expect(apiMock.post).toHaveBeenCalledWith("/delivery/mock/orders/8/simulate", { event: "picked_up" });
  });
});
