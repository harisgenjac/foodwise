import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import CartPage from "./CartPage.js";
import AppToaster from "../components/AppToaster.js";
import { CartProvider } from "../context/CartContext.js";
import { apiMock, axiosError, makeCart, makeCartLine, makeUser, renderWithProviders, t } from "../test/utils.js";
import { WEEKDAYS, type Schedule } from "../utils/schedule.js";
import type { Cart, CartDelivery } from "../types/index.js";

// GET /cart answers the current `cart`; a test changes it to what the server would answer next.
let cart: Cart;
let delivery: CartDelivery;

// Tuesday 1 December 2026, 14:10 local time.
const NOW = new Date(2026, 11, 1, 14, 10);
const TODAY = "2026-12-01";
// The store's pickup hours today (Tuesday); other days 08:00–20:00.
const hoursToday = (hours: { open: string; close: string } | null): Schedule =>
  Object.fromEntries(WEEKDAYS.map((day) => [day, day === "tue" ? hours : { open: "08:00", close: "20:00" }])) as Schedule;

const withStore = (base: Cart, store: Partial<NonNullable<Cart["store"]>>): Cart => ({ ...base, store: { ...base.store!, ...store } });
const flags = (value: Partial<Cart["items"][number]["flags"]>) => value as Cart["items"][number]["flags"];

const renderPage = () =>
  renderWithProviders(
    <CartProvider enabled>
      <CartPage />
      <AppToaster />
    </CartProvider>,
    {
      route: "/cart",
      path: "/cart",
      user: makeUser({ role: "RESTAURANT", address: "Titova 20", city: "Sarajevo" }),
      get: { "/cart": () => ({ cart }), "/cart/delivery": () => ({ delivery }) },
    },
  );

const lines = () => screen.getAllByTestId("cart-line");
const sendButton = () => screen.getByRole("button", { name: t("cart.bar.send") });
const slotGroup = (label: string) => screen.getByRole("group", { name: new RegExp(label) });
const slots = (label: string) => within(slotGroup(label)).getAllByRole("button").map((button) => button.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  // react-hot-toast asks matchMedia about reduced motion; jsdom has none.
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: true, media: query }));
  vi.spyOn(console, "error").mockImplementation(() => {});
  delivery = { available: true, price: "9.10", estimated_pickup_at: "", estimated_delivery_at: "", standard_minutes: { min: 30, max: 40 } };
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  act(() => toast.remove());
});

describe("CartPage", () => {
  it("shows an empty cart with a link to the offers", async () => {
    cart = makeCart([]);
    renderPage();
    const empty = await screen.findByTestId("cart-empty");
    expect(within(empty).getByText(t("cart.empty.title"))).toBeInTheDocument();
    expect(within(empty).getByRole("link", { name: t("cart.empty.action") })).toHaveAttribute("href", "/search");
  });

  it("shows the store, the products with their prices, expiry and totals, and that nothing is held", async () => {
    cart = makeCart([
      makeCartLine({ product_id: 1, name: "Piletina", expiry_date: "2026-12-08" }),
      makeCartLine({ product_id: 2, name: "Mladi sir", unit: "kom", quantity: "2", original_price: "5.80", discounted_price: "3.10", unit_price_seen: "3.10", expiry_date: "2026-12-02" }),
    ]);
    renderPage();
    expect(await screen.findByRole("link", { name: "Prodavnica Merkator" })).toHaveAttribute("href", "/stores/2");
    expect(screen.getByText("Ferhadija 5, Sarajevo · 2,1 km")).toBeInTheDocument();
    expect(lines()).toHaveLength(2);
    const [chicken, cheese] = lines();
    expect(within(chicken!).getByRole("link", { name: "Piletina" })).toHaveAttribute("href", "/products/1");
    expect(within(chicken!).getByTestId("cart-line-expiry")).toHaveTextContent(t("cart.item.expires", { when: t("product.expiresInDays", { count: 7 }) }));
    expect(within(chicken!).getByTestId("cart-line-expiry")).not.toHaveClass("text-danger-700");
    // Expiring tomorrow is red.
    expect(within(cheese!).getByTestId("cart-line-expiry")).toHaveTextContent(t("cart.item.expires", { when: t("product.expiresTomorrow") }));
    expect(within(cheese!).getByTestId("cart-line-expiry")).toHaveClass("text-danger-700");
    expect(within(cheese!).getByText("3,10 KM")).toBeInTheDocument();
    expect(within(cheese!).getByText("5,80 KM").closest("s")).not.toBeNull();
    expect(within(cheese!).getByTestId("cart-line-total")).toHaveTextContent("6,20 KM");
    expect(screen.getByText(t("cart.notHeld"))).toBeInTheDocument();
  });

  it("offers pickup today at the slots from the next one after now to the end of today's pickup hours", async () => {
    cart = withStore(makeCart(), { pickup_schedule: hoursToday({ open: "08:00", close: "16:30" }) });
    renderPage();
    await screen.findByText("Piletina");
    expect(screen.getByRole("radio", { name: new RegExp(t("cart.method.pickup")) })).toBeChecked();
    expect(screen.getByText(t("cart.pickup.hours", { open: "08:00", close: "16:30" }))).toBeInTheDocument();
    expect(slots(t("cart.pickup.label"))).toEqual(["14:30", "15:00", "15:30", "16:00"]);
    // No date field: a pickup is only for today.
    expect(screen.queryByLabelText(t("orderForm.pickupDate"))).not.toBeInTheDocument();

    expect(sendButton()).toBeDisabled();
    expect(screen.getByTestId("cart-send-choice")).toHaveTextContent(t("cart.bar.pickupChoose"));
    expect(sendButton()).toHaveAccessibleDescription(t("cart.bar.reasons.pickupTime"));

    await userEvent.click(within(slotGroup(t("cart.pickup.label"))).getByRole("button", { name: "15:30" }));
    expect(within(slotGroup(t("cart.pickup.label"))).getByRole("button", { name: "15:30" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("cart-send-choice")).toHaveTextContent(t("cart.bar.pickupAt", { time: "15:30" }));
    expect(sendButton()).toBeEnabled();
    expect(screen.queryByTestId("cart-send-reason")).not.toBeInTheDocument();
  });

  it("disables pickup with a note when no pickup time is left today", async () => {
    // Closed today and no delivery: pickup stays chosen, with the note and the reason.
    cart = withStore(makeCart(), { pickup_schedule: hoursToday(null), delivery_enabled: false });
    const { unmount } = renderPage();
    expect(await screen.findByTestId("pickup-none")).toHaveTextContent(t("cart.pickup.closedToday"));
    expect(screen.getByRole("radio", { name: new RegExp(t("cart.method.pickup")) })).toBeDisabled();
    expect(screen.queryByRole("radio", { name: new RegExp(t("cart.method.delivery")) })).not.toBeInTheDocument();
    expect(screen.getByTestId("cart-send-reason")).toHaveTextContent(t("cart.bar.reasons.noPickupToday"));
    unmount();

    // The hours are over and the store delivers: delivery is chosen instead.
    cart = withStore(makeCart(), { pickup_schedule: hoursToday({ open: "08:00", close: "14:00" }) });
    renderPage();
    expect(await screen.findByRole("radio", { name: new RegExp(t("cart.method.delivery")) })).toBeChecked();
    expect(screen.getByRole("radio", { name: new RegExp(t("cart.method.pickup")) })).toBeDisabled();
    expect(screen.getByTestId("method-pickup")).toHaveTextContent(t("cart.method.pickupNone"));
  });

  it("sends a standard delivery with its price in the summary and the bar", async () => {
    cart = makeCart([makeCartLine({ quantity: "2", original_price: "10.00", discounted_price: "5.00" })], { totals: { lines: 1, total: "10.00" } });
    apiMock.post.mockResolvedValue({
      data: {
        order: { id: 56, code: "D3LV", fulfilment_method: "DELIVERY", delivery_mode: "STANDARD", pickup_at: "2026-12-01T14:45:00", delivery_fee_estimate: "9.10", delivery_estimated_at: "2026-12-01T13:50:00.000Z", items: [{ quantity: "2", unit_price: "5.00" }] },
        changes: [],
      },
    });
    renderPage();
    await screen.findByText("Piletina");
    // The summary without delivery.
    expect(within(screen.getByTestId("cart-summary")).queryByText(t("orders.totals.delivery", { kind: t("orders.totals.estimate") }))).not.toBeInTheDocument();
    expect(screen.getByTestId("cart-summary-total")).toHaveTextContent("10,00 KM");
    expect(screen.getByTestId("cart-send-total")).toHaveTextContent("10,00 KM");

    // The price comes with the quote.
    await waitFor(() => expect(screen.getByTestId("method-delivery")).toHaveTextContent(t("cart.method.deliveryPrice", { price: "9,10 KM" })));
    await userEvent.click(screen.getByRole("radio", { name: new RegExp(t("cart.method.delivery")) }));
    expect(screen.getByRole("radio", { name: new RegExp(t("cart.delivery.standard")) })).toBeChecked();
    expect(screen.getByTestId("delivery-standard")).toHaveTextContent(t("cart.delivery.standardSub", { min: 30, max: 40 }));
    expect(screen.getByTestId("delivery-address")).toHaveTextContent(
      t("cart.delivery.address", { address: "Titova 20, Sarajevo", price: "9,10 KM" }),
    );
    const summary = screen.getByTestId("cart-summary");
    expect(within(summary).getByText(t("cart.summary.items", { count: 1 }))).toBeInTheDocument();
    expect(within(summary).getByText(t("orders.totals.delivery", { kind: t("orders.totals.estimate") }))).toBeInTheDocument();
    expect(within(summary).getByText("9,10 KM")).toBeInTheDocument();
    // The total in the summary includes the delivery.
    expect(within(summary).getByText(t("cart.summary.total"))).toBeInTheDocument();
    expect(within(summary).getByTestId("cart-summary-total")).toHaveTextContent("19,10 KM");
    expect(screen.getByTestId("cart-send-choice")).toHaveTextContent(t("cart.bar.standard", { min: 30, max: 40 }));
    expect(screen.getByTestId("cart-send-total")).toHaveTextContent("19,10 KM");

    await userEvent.click(sendButton());
    expect(apiMock.post).toHaveBeenCalledWith("/orders", {
      fulfilment_method: "DELIVERY",
      delivery_mode: "STANDARD",
      accept_partial: true,
      items: [{ product_id: 1, quantity: 2, unit_price: "5.00" }],
    });
    expect(await screen.findByRole("heading", { name: t("orders.send.sentTitle", { code: "#D3LV" }) })).toBeInTheDocument();
  });

  it("schedules a delivery for a slot today, up to the closing time", async () => {
    cart = withStore(makeCart(), { pickup_schedule: hoursToday({ open: "08:00", close: "16:00" }) });
    apiMock.post.mockResolvedValue({
      data: {
        order: { id: 57, code: "Z4KA", fulfilment_method: "DELIVERY", delivery_mode: "SCHEDULED", pickup_at: "2026-12-01T15:29:00", delivery_fee_estimate: "9.10", delivery_estimated_at: "2026-12-01T15:00:00.000Z", items: [{ quantity: "2", unit_price: "5.00" }] },
        changes: [],
      },
    });
    renderPage();
    await screen.findByText("Piletina");
    await userEvent.click(await screen.findByRole("radio", { name: new RegExp(t("cart.method.delivery")) }));
    await userEvent.click(screen.getByRole("radio", { name: new RegExp(t("cart.delivery.scheduled")) }));
    expect(screen.getByText(t("cart.delivery.until", { time: "16:00" }))).toBeInTheDocument();
    expect(slots(t("cart.delivery.slotsLabel"))).toEqual(["14:30", "15:00", "15:30", "16:00"]);
    expect(screen.getByTestId("cart-send-choice")).toHaveTextContent(t("cart.bar.deliveryChoose"));
    expect(sendButton()).toBeDisabled();
    expect(sendButton()).toHaveAccessibleDescription(t("cart.bar.reasons.deliveryTime"));

    await userEvent.click(within(slotGroup(t("cart.delivery.slotsLabel"))).getByRole("button", { name: "16:00" }));
    expect(screen.getByTestId("cart-send-choice")).toHaveTextContent(t("cart.bar.scheduledAt", { time: "16:00" }));
    await userEvent.click(screen.getByRole("checkbox", { name: new RegExp(t("cart.partial.title")) }));
    await userEvent.click(sendButton());
    expect(apiMock.post).toHaveBeenCalledWith("/orders", {
      fulfilment_method: "DELIVERY",
      delivery_mode: "SCHEDULED",
      delivery_time: `${TODAY}T16:00`,
      accept_partial: false,
      items: [{ product_id: 1, quantity: 2, unit_price: "5.00" }],
    });
  });

  it("says why delivery is not possible", async () => {
    cart = makeCart();
    delivery = { available: false, reason: "OUT_OF_ZONE" };
    renderPage();
    await screen.findByText("Piletina");
    await waitFor(() => expect(screen.getByTestId("method-delivery")).toHaveTextContent(t("cart.method.deliveryUnavailable")));
    await userEvent.click(screen.getByRole("radio", { name: new RegExp(t("cart.method.delivery")) }));
    expect(screen.getByTestId("delivery-unavailable")).toHaveTextContent(t("cart.delivery.reasons.OUT_OF_ZONE"));
    expect(screen.getByTestId("cart-send-reason")).toHaveTextContent(t("cart.bar.reasons.deliveryUnavailable"));
  });

  it("changes the quantity with the stepper and removes a product", async () => {
    cart = makeCart([makeCartLine({ product_id: 1, name: "Piletina", quantity: "2", available_quantity: "3" })]);
    apiMock.put.mockImplementation(async () => ({ data: { cart } }));
    apiMock.delete.mockResolvedValue({ data: { cart: makeCart([]) } });
    renderPage();
    const line = (await screen.findAllByTestId("cart-line"))[0]!;
    await userEvent.click(within(line).getByRole("button", { name: t("stepper.increase", { name: "Piletina" }) }));
    expect(apiMock.put).toHaveBeenLastCalledWith("/cart/items/1", { quantity: 3 });
    await userEvent.click(within(line).getByRole("button", { name: t("cart.remove", { name: "Piletina" }) }));
    expect(apiMock.delete).toHaveBeenCalledWith("/cart/items/1");
    expect(await screen.findByTestId("cart-empty")).toBeInTheDocument();
  });

  it("shows an unavailable product in grey without the stepper and keeps the order until it is removed", async () => {
    cart = withStore(makeCart([
      makeCartLine({ product_id: 1, name: "Piletina" }),
      makeCartLine({ product_id: 2, name: "Kajmak", available_quantity: "0", flags: flags({ unavailable: true, unavailable_reason: "SOLD_OUT" }) }),
    ]), { pickup_schedule: null });
    const remaining = makeCart([cart.items[0]!]);
    apiMock.delete.mockResolvedValue({ data: { cart: remaining } });
    renderPage();
    await screen.findByText("Kajmak");
    const unavailable = lines()[1]!;
    expect(within(unavailable).getByTestId("cart-line-unavailable")).toHaveTextContent(t("cart.item.unavailable"));
    expect(within(unavailable).queryByTestId("cart-stepper")).not.toBeInTheDocument();
    expect(unavailable.querySelector("img")).toHaveClass("grayscale");
    expect(within(screen.getByTestId("cart-summary")).getByText(t("cart.summary.items", { count: 1 }))).toBeInTheDocument();

    await userEvent.click(within(slotGroup(t("cart.pickup.label"))).getByRole("button", { name: "15:00" }));
    expect(sendButton()).toBeDisabled();
    expect(sendButton()).toHaveAccessibleDescription(t("cart.bar.reasons.unavailableItems"));

    await userEvent.click(within(unavailable).getByRole("button", { name: t("cart.remove", { name: "Kajmak" }) }));
    expect(apiMock.delete).toHaveBeenCalledWith("/cart/items/2");
    await waitFor(() => expect(sendButton()).toBeEnabled());
  });

  it("lowers a quantity to what is available and takes a new price, each with a toast", async () => {
    cart = makeCart([
      makeCartLine({ product_id: 1, name: "Mladi sir", unit: "kom", quantity: "5", available_quantity: "2", flags: flags({ quantity_exceeds: true }) }),
      makeCartLine({ product_id: 2, name: "Hljeb", unit_price_seen: "1.50", discounted_price: "1.30", flags: flags({ price_lowered: true }) }),
    ]);
    const fixed = makeCart([
      makeCartLine({ product_id: 1, name: "Mladi sir", unit: "kom", quantity: "2", available_quantity: "2" }),
      makeCartLine({ product_id: 2, name: "Hljeb", unit_price_seen: "1.30", discounted_price: "1.30" }),
    ]);
    apiMock.put.mockResolvedValue({ data: { cart: fixed } });
    renderPage();
    expect(await screen.findByText(t("cart.quantityReduced", { name: "Mladi sir", amount: "2 kom" }))).toBeInTheDocument();
    expect(await screen.findByText(t("cart.priceChanged", { name: "Hljeb", price: "1,30 KM" }))).toBeInTheDocument();
    expect(apiMock.put).toHaveBeenCalledWith("/cart/items/1", { quantity: 2, accept_price: true });
    expect(apiMock.put).toHaveBeenCalledWith("/cart/items/2", { quantity: 2, accept_price: true });
    // Each change is made once.
    await waitFor(() => expect(within(lines()[0]!).getByRole("textbox")).toHaveValue("2"));
    expect(apiMock.put).toHaveBeenCalledTimes(2);
  });

  it("sends a pickup today and shows what was sent", async () => {
    cart = makeCart([makeCartLine({ product_id: 1, name: "Piletina", quantity: "4", available_quantity: "10" })]);
    apiMock.post.mockImplementation(async () => {
      cart = makeCart([]);
      return {
        data: {
          order: { id: 55, code: "K7PM", fulfilment_method: "PICKUP", delivery_mode: null, pickup_at: "2026-12-01T16:30:00", delivery_fee_estimate: null, delivery_estimated_at: null, items: [{ quantity: "4", unit_price: "5.00" }] },
          changes: [],
        },
      };
    });
    renderPage();
    await screen.findByText("Piletina");
    await userEvent.click(within(slotGroup(t("cart.pickup.label"))).getByRole("button", { name: "16:30" }));
    await userEvent.click(sendButton());
    expect(apiMock.post).toHaveBeenCalledWith("/orders", {
      fulfilment_method: "PICKUP",
      pickup_at: `${TODAY}T16:30`,
      accept_partial: true,
      items: [{ product_id: 1, quantity: 4, unit_price: "5.00" }],
    });
    expect(await screen.findByRole("heading", { name: t("orders.send.sentTitle", { code: "#K7PM" }) })).toBeInTheDocument();
    expect(screen.getByText(t("orders.send.sentText", { total: "20,00 KM", store: "Prodavnica Merkator" }))).toBeInTheDocument();
    expect(screen.getByText(t("cart.sent.pickup", { time: "16:30" }))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t("cart.sent.viewOrder") })).toHaveAttribute("href", "/orders/55");
  });

  it("reloads the cart when the order was not sent, and shows the server's other refusals", async () => {
    const errorToast = vi.spyOn(toast, "error");
    cart = makeCart([makeCartLine()], { pending_orders: 9 });
    apiMock.post.mockRejectedValueOnce(
      Object.assign(axiosError(409, "The order could not be sent."), {
        response: { status: 409, data: { error: "The order could not be sent.", code: "ORDER_NOT_SENT", lines: [] } },
      }),
    );
    renderPage();
    expect(await screen.findByText(t("cart.checkout.pending", { pending: 9, max: 10 }))).toBeInTheDocument();
    await userEvent.click(within(slotGroup(t("cart.pickup.label"))).getByRole("button", { name: "15:00" }));
    const loads = apiMock.get.mock.calls.filter(([url]) => url === "/cart").length;
    await userEvent.click(sendButton());
    await waitFor(() => expect(errorToast).toHaveBeenCalledWith(t("cart.checkout.notSent")));
    expect(apiMock.get.mock.calls.filter(([url]) => url === "/cart").length).toBeGreaterThan(loads);

    apiMock.post.mockRejectedValueOnce(axiosError(409, "Imate previše narudžbi koje čekaju odgovor (10)."));
    await userEvent.click(sendButton());
    await waitFor(() => expect(errorToast).toHaveBeenCalledWith("Imate previše narudžbi koje čekaju odgovor (10)."));
  });

  it("cannot send while the store has paused orders", async () => {
    cart = withStore(makeCart(), { orders_paused: true, orders_paused_until: null });
    renderPage();
    expect(await screen.findByText(t("orderPause.notice", { until: t("orderPause.untilResumed") }))).toBeInTheDocument();
    expect(sendButton()).toBeDisabled();
    expect(screen.getByTestId("cart-send-reason")).toHaveTextContent(t("cart.bar.reasons.paused"));
  });

  it("empties the cart after a confirmation", async () => {
    cart = makeCart();
    apiMock.delete.mockResolvedValue({ data: { cart: makeCart([]) } });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: t("cart.emptyCart") }));
    const dialog = screen.getByRole("dialog", { name: t("cart.emptyConfirm.title") });
    await userEvent.click(within(dialog).getByRole("button", { name: t("cart.emptyCart") }));
    expect(apiMock.delete).toHaveBeenCalledWith("/cart");
    expect(await screen.findByTestId("cart-empty")).toBeInTheDocument();
  });
});
