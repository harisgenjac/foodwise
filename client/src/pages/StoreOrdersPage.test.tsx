import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import StoreOrdersPage from "./StoreOrdersPage.js";
import { apiMock, makeOrder, makeOrderItem, makeUser, renderWithProviders, t } from "../test/utils.js";
import { inMinutes as minutesFromNow } from "../test/clock.js";
import type { Order } from "../types/index.js";

const STORE = makeUser({ role: "STORE" });

const renderPage = (orders: Order[], route = "/orders", total = orders.length) =>
  renderWithProviders(<StoreOrdersPage />, {
    route,
    path: "/orders",
    user: STORE,
    get: { "/orders/store": { orders, total } },
  });

const lastParams = () =>
  apiMock.get.mock.calls.filter(([url]) => url === "/orders/store").at(-1)?.[1]?.params as Record<string, unknown>;
const card = (code: string) =>
  screen.getAllByTestId("order-card").find((element) => within(element).queryByText(new RegExp(code)))!;
const row = (code: string, key: string) => within(card(code)).getByTestId(`order-row-${key}`);
// From the frozen test clock (test/clock.ts), so the fixtures below agree with the page.
const inMinutes = (minutes: number) => minutesFromNow(minutes).toISOString();

const PENDING = makeOrder({
  id: 1,
  code: "AAAA",
  business_name: "Restoran Ukus",
  item_count: 4,
  accept_partial: false,
  total: "93.70",
  auto_reject_at: inMinutes(12),
  fulfilment_method: "DELIVERY",
  delivery_mode: "STANDARD",
  items: [
    makeOrderItem({ id: 11, product_name: "Piletina", quantity: "2.5" }),
    makeOrderItem({ id: 12, product_name: "Mlijeko" }),
    makeOrderItem({ id: 13, product_name: "Sir" }),
    makeOrderItem({ id: 14, product_name: "Jaja" }),
  ],
});
const LATER = makeOrder({ id: 4, code: "DDDD", auto_reject_at: inMinutes(40), pickup_at: "2030-12-04T16:30:00" });
const CONFIRMED = makeOrder({
  id: 2,
  code: "BBBB",
  status: "Confirmed",
  pickup_at: inMinutes(-60),
  business_name: "Bistro Javorak",
  prepared_at: inMinutes(-120),
  in_preparation: true,
});
const IN_DELIVERY = makeOrder({ id: 3, code: "CCCC", status: "InDelivery", fulfilment_method: "DELIVERY" });

describe("StoreOrdersPage", () => {
  it("opens on Pending orders with a removable status chip; Očisti clears it", async () => {
    renderPage([PENDING]);
    await waitFor(() => expect(lastParams()).toMatchObject({ status: "Pending" }));
    const chip = await screen.findByText(t("storeOrders.statusChip", { status: t("orderStatus.Pending") }));
    expect(chip).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: t("listFilters.clear") }));
    await waitFor(() => expect(lastParams()).toMatchObject({ status: "", name: "", code: "", method: "", city_id: "" }));
    expect(screen.queryByTestId("active-filter")).not.toBeInTheDocument();
  });

  it("starts filtered by ?status= and falls back to Pending for an unknown one", async () => {
    const { unmount } = renderPage([], "/orders?status=Confirmed");
    await waitFor(() => expect(lastParams()).toMatchObject({ status: "Confirmed" }));
    unmount();

    renderPage([], "/orders?status=Nope");
    await waitFor(() => expect(lastParams()).toMatchObject({ status: "Pending" }));
  });

  it("shows each order's rows, the products and a link to the order", async () => {
    renderPage([PENDING, LATER]);
    const title = await screen.findByRole("link", { name: t("orders.title", { code: "#AAAA" }) });
    expect(title).toHaveAttribute("href", "/orders/1");
    expect(within(card("AAAA")).getByText(t("orders.moreItems", { first: "Piletina 2,5 kg", count: 3 }))).toBeInTheDocument();
    expect(row("AAAA", "buyer")).toHaveTextContent("Restoran Ukus");
    expect(row("AAAA", "items")).toHaveTextContent(t("orders.itemCount", { count: 4 }));
    expect(row("AAAA", "total")).toHaveTextContent("93,70 KM");
    expect(row("AAAA", "method")).toHaveTextContent(t("orders.delivery.cardLabel"));
    expect(within(row("AAAA", "method")).getByTestId("order-delivery-mode")).toHaveTextContent(t("orders.delivery.standard"));
    expect(within(row("DDDD", "method")).queryByTestId("order-delivery-mode")).not.toBeInTheDocument();
    // The courier's time is known only once the store accepts.
    expect(row("AAAA", "time")).toHaveTextContent(`${t("storeOrders.courierArrival")}—`);
    expect(row("AAAA", "partial")).toHaveTextContent(t("storeOrders.no"));
    expect(row("DDDD", "time")).toHaveTextContent("04.12.2030., 16:30");
    expect(row("DDDD", "partial")).toHaveTextContent(t("storeOrders.yes"));
    expect(within(card("AAAA")).getByText("+1")).toBeInTheDocument();

    const products = within(card("AAAA")).getByRole("button", { name: t("storeOrders.itemsLabel", { code: "#AAAA" }) });
    await act(async () => products.focus());
    const list = document.getElementById(products.getAttribute("aria-describedby")!)!;
    expect(list).toHaveAttribute("data-open", "true");
    expect(within(list).getByText(t("storeOrders.itemsTitle", { count: 4 }))).toBeInTheDocument();
    expect(within(list).getByText("Jaja")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(list).toHaveAttribute("data-open", "false");
  });

  it("shows the auto-reject chip only 15 minutes or less before the deadline, with its reason", async () => {
    renderPage([PENDING, LATER]);
    const chip = await within(await waitFor(() => card("AAAA"))).findByTestId("auto-reject-chip");
    expect(chip).toHaveTextContent(t("storeOrders.autoReject.chip", { count: 12 }));
    expect(within(card("DDDD")).queryByTestId("auto-reject-chip")).not.toBeInTheDocument();

    await userEvent.hover(chip);
    const tip = document.getElementById(chip.getAttribute("aria-describedby")!)!;
    expect(tip).toHaveAttribute("data-open", "true");
    expect(tip).toHaveTextContent(t("storeOrders.autoReject.after"));
    expect(tip).toHaveTextContent(/15/);
  });

  it("Prihvati opens the decision dialog, Odbij opens it on rejecting the order", async () => {
    renderPage([PENDING]);
    await userEvent.click(await within(await waitFor(() => card("AAAA"))).findByRole("button", { name: t("storeOrders.accept") }));
    let dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: t("orders.decision.title", { code: "#AAAA" }) })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: t("orders.decision.accept") })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: t("orders.decision.rejectOrder") })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: t("orders.decision.back") }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await userEvent.click(within(card("AAAA")).getByRole("button", { name: t("storeOrders.reject") }));
    dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: t("orders.decision.rejectTitle", { code: "#AAAA" }) })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: t("orders.decision.back") }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("a confirmed pickup past its time shows only Označi kao preuzeto; others a note", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Order marked as picked up." } });
    renderPage([CONFIRMED, IN_DELIVERY]);
    await waitFor(() => card("BBBB"));
    // A missed pickup is cancelled at midnight: no late badge and no Otkaži.
    expect(within(card("BBBB")).queryByTestId("order-late")).not.toBeInTheDocument();
    expect(within(card("BBBB")).queryByRole("button", { name: /Otkaži/ })).not.toBeInTheDocument();
    expect(within(card("CCCC")).getByTestId("order-note")).toHaveTextContent(t("storeOrders.note.courierHasGoods"));

    await userEvent.click(within(card("BBBB")).getByRole("button", { name: t("pickups.completeButton") }));
    const dialog = screen.getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: t("pickups.confirmCompleteButton") }));
    expect(apiMock.post).toHaveBeenCalledWith("/orders/2/complete");
  });

  it("disables Označi kao preuzeto until the order is marked ready in Priprema", async () => {
    renderPage([{ ...CONFIRMED, prepared_at: null }]);
    await waitFor(() => card("BBBB"));
    const button = within(card("BBBB")).getByRole("button", { name: t("pickups.completeButton") });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-describedby", "prepare-first-2");
    expect(within(card("BBBB")).getByRole("link", { name: t("packing.openInPreparation") })).toHaveAttribute("href", "/packing?order=BBBB");
  });

  it("searches by the code without its # and filters by method in the drawer", async () => {
    renderPage([PENDING]);
    await screen.findByText(t("orders.title", { code: "#AAAA" }));

    await userEvent.type(screen.getByLabelText(t("orders.searchCode")), "#k7-p");
    expect(screen.getByLabelText(t("orders.searchCode"))).toHaveValue("#K7P");
    await waitFor(() => expect(lastParams()).toMatchObject({ code: "K7P" }));

    await userEvent.click(screen.getByRole("button", { name: new RegExp(t("listFilters.button")) }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: t("myOrders.filters.method.delivery") }));
    await waitFor(() => expect(lastParams()).toMatchObject({ method: "delivery" }));
  });

  it("shows Prikazano X od Y and an empty state per filter", async () => {
    const { unmount } = renderPage([PENDING], "/orders", 1);
    expect(await screen.findByText(t("common.showingOf", { shown: 1, total: 1 }))).toBeInTheDocument();
    unmount();

    renderPage([]);
    expect(await screen.findByText(t("storeOrders.noPendingTitle"))).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: t("storeOrders.showAll") }));
    expect(await screen.findByText(t("orders.storeEmptyTitle"))).toBeInTheDocument();
  });
});
