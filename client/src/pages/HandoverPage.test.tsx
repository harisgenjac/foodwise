import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import HandoverPage from "./HandoverPage.js";
import { apiMock, axiosError, makeOrder, makeOrderItem, makeUser, renderWithProviders, t } from "../test/utils.js";
import type { Order } from "../types/index.js";

const PREPARED = { status: "Confirmed" as const, prepared_at: "2030-01-01T08:00:00.000Z", in_preparation: true };

// A ready order of one product ("Piletina 2 kg").
const ready = ({ product_name = "Piletina", ...overrides }: Partial<Order> & { product_name?: string }) =>
  makeOrder({ ...PREPARED, ...overrides, items: overrides.items ?? [makeOrderItem({ product_name, status: "Confirmed" })] });

const pickupK7 = ready({ id: 1, code: "K7PM", business_name: "Restoran Panorama", pickup_at: "2030-01-01T15:00:00.000Z" });
const pickupK8 = ready({ id: 2, code: "K8AB", business_name: "Bistro Javorak", pickup_at: "2030-01-01T18:00:00.000Z", product_name: "Mlijeko" });
const deliveryYP = ready({
  id: 3,
  code: "YP8V",
  fulfilment_method: "DELIVERY",
  pickup_at: "2030-01-01T14:00:00.000Z",
  product_name: "Pavlaka",
  delivery: {
    status: "COURIER_ASSIGNED",
    price: "4.00",
    cash_to_collect: null,
    estimated_pickup_at: "2030-01-01T14:21:00.000Z",
    estimated_delivery_at: null,
    courier_name: "Tarik Hadžić",
    courier_phone: "+387 61 222 333",
    tracking_url: null,
    failure_reason: null,
  },
});
// In preparation (not shown), and a delivery that failed before the pickup (the restaurant decides).
const inPreparation = ready({ id: 4, code: "PR3P", prepared_at: null });
const failedDelivery = ready({
  id: 5,
  code: "FA1L",
  fulfilment_method: "DELIVERY",
  delivery: { ...deliveryYP.delivery!, status: "FAILED", courier_name: null, courier_phone: null, failure_code: "NO_COURIER" },
});

const renderPage = ({ today = [] as Order[], completed = [] as Order[], total }: { today?: Order[]; completed?: Order[]; total?: number } = {}) =>
  renderWithProviders(<HandoverPage />, {
    route: "/pickups",
    path: "/pickups",
    user: makeUser({ role: "STORE" }),
    get: {
      "/orders/pickups": (params: { scope: string }) =>
        params.scope === "completed" ? { orders: completed, total: total ?? completed.length } : { orders: today },
    },
  });

const rows = () => screen.queryAllByTestId("handover-row");
const rowCodes = () => rows().map((row) => row.getAttribute("data-code"));
const codeInput = () => screen.getByRole("textbox", { name: t("handover.code.label") });
const historyParams = () =>
  apiMock.get.mock.calls
    .map(([url, config]) => ({ url, params: config?.params as Record<string, unknown> | undefined }))
    .filter(({ url, params }) => url === "/orders/pickups" && params?.scope === "completed")
    .map(({ params }) => params);

describe("HandoverPage", () => {
  it("lists only the ready orders, by the time the other side comes, with the Danas count", async () => {
    renderPage({ today: [pickupK8, inPreparation, pickupK7, failedDelivery, deliveryYP] });

    await waitFor(() => expect(rows()).toHaveLength(3));
    // The courier's estimate (14:21) for the delivery, the pickup time for the others.
    expect(rowCodes()).toEqual(["YP8V", "K7PM", "K8AB"]);
    expect(screen.getByRole("tab", { name: new RegExp(t("handover.tabs.today")) })).toHaveTextContent("3");
    expect(screen.queryByText("#PR3P")).not.toBeInTheDocument();
    expect(screen.queryByText("#FA1L")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: t("handover.title") })).toBeInTheDocument();
    expect(screen.getByText(t("handover.footnote"))).toBeInTheDocument();
    // No upcoming tab, no Priprema link, no product search on Danas.
    expect(screen.getAllByRole("tab")).toHaveLength(2);
    expect(screen.queryByRole("link", { name: t("packing.title") })).not.toBeInTheDocument();
  });

  it("shows a row's code link, pills, restaurant phone and products", async () => {
    renderPage({ today: [{ ...pickupK7, party_phone: "062 444 555" }] });
    const row = (await screen.findAllByTestId("handover-row"))[0]!;

    expect(within(row).getByRole("link", { name: "#K7PM" })).toHaveAttribute("href", "/orders/1");
    expect(within(row).getByText(t("handover.method.pickup"))).toBeInTheDocument();
    expect(within(row).getByText(/Spremno|Ready/)).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "062 444 555" })).toHaveAttribute("href", "tel:062 444 555");
    expect(within(row).getByText(/Piletina 2 kg/)).toHaveTextContent("10,00 KM");
    expect(within(row).getByText(t("handover.restaurantComes"))).toBeInTheDocument();
  });

  it("gives a delivery no action: the courier, the phone and that the courier collects", async () => {
    renderPage({ today: [deliveryYP, { ...deliveryYP, id: 6, code: "WA1T", delivery: { ...deliveryYP.delivery!, status: "CREATED", courier_name: null, courier_phone: null } }] });
    const [assigned, waiting] = await screen.findAllByTestId("handover-row");

    for (const row of [assigned!, waiting!]) {
      expect(within(row).queryByRole("button")).not.toBeInTheDocument();
      expect(within(row).getByText(t("handover.courierTakes"))).toBeInTheDocument();
      expect(within(row).getByText(t("handover.courierComes"))).toBeInTheDocument();
    }
    expect(within(assigned!).getByText(/Tarik Hadžić/)).toBeInTheDocument();
    expect(within(assigned!).getByRole("link", { name: "+387 61 222 333" })).toHaveAttribute("href", "tel:+387 61 222 333");
    expect(within(waiting!).getByText(t("handover.waitingForCourier"))).toBeInTheDocument();
  });

  it("filters by who comes, with counts and aria-pressed", async () => {
    renderPage({ today: [pickupK7, pickupK8, deliveryYP] });
    await waitFor(() => expect(rows()).toHaveLength(3));

    const all = screen.getByRole("button", { name: `${t("handover.filters.all")} 3` });
    const restaurants = screen.getByRole("button", { name: `${t("handover.filters.pickup")} 2` });
    const couriers = screen.getByRole("button", { name: `${t("handover.filters.delivery")} 1` });
    expect(all).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(couriers);
    expect(couriers).toHaveAttribute("aria-pressed", "true");
    expect(all).toHaveAttribute("aria-pressed", "false");
    expect(rowCodes()).toEqual(["YP8V"]);

    await userEvent.click(restaurants);
    expect(rowCodes()).toEqual(["K7PM", "K8AB"]);
  });

  it("outlines the orders whose code starts with the typed text, from two characters, # optional", async () => {
    renderPage({ today: [pickupK7, pickupK8, deliveryYP] });
    await waitFor(() => expect(rows()).toHaveLength(3));
    const highlighted = () => rows().filter((row) => row.hasAttribute("data-highlighted")).map((row) => row.getAttribute("data-code"));

    await userEvent.type(codeInput(), "k");
    expect(codeInput()).toHaveValue("K");
    expect(highlighted()).toEqual([]);

    await userEvent.type(codeInput(), "7");
    expect(highlighted()).toEqual(["K7PM"]);

    await userEvent.clear(codeInput());
    await userEvent.type(codeInput(), "#k");
    expect(highlighted()).toEqual([]);
    await userEvent.type(codeInput(), "8");
    expect(highlighted()).toEqual(["K8AB"]);
    expect(screen.getByTestId("handover-no-match")).toBeEmptyDOMElement();
  });

  it("says when no ready order has the code", async () => {
    renderPage({ today: [pickupK7, inPreparation] });
    await waitFor(() => expect(rows()).toHaveLength(1));

    // An order still in preparation does not count.
    await userEvent.type(codeInput(), "PR3P");
    expect(screen.getByTestId("handover-no-match")).toHaveTextContent(t("handover.code.noMatch"));
    expect(rows().some((row) => row.hasAttribute("data-highlighted"))).toBe(false);
  });

  it("brings every order back when the match is hidden by the filter", async () => {
    renderPage({ today: [pickupK7, deliveryYP] });
    await waitFor(() => expect(rows()).toHaveLength(2));
    await userEvent.click(screen.getByRole("button", { name: `${t("handover.filters.delivery")} 1` }));
    expect(rowCodes()).toEqual(["YP8V"]);

    await userEvent.type(codeInput(), "K7");
    expect(screen.getByRole("button", { name: `${t("handover.filters.all")} 2` })).toHaveAttribute("aria-pressed", "true");
    expect(rows().find((row) => row.getAttribute("data-code") === "K7PM")).toHaveAttribute("data-highlighted");
  });

  it("opens the confirmation with Enter on a single matching pickup, not on a delivery", async () => {
    renderPage({ today: [pickupK7, pickupK8, deliveryYP] });
    await waitFor(() => expect(rows()).toHaveLength(3));

    await userEvent.type(codeInput(), "YP{Enter}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await userEvent.clear(codeInput());
    await userEvent.type(codeInput(), "K{Enter}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await userEvent.type(codeInput(), "7{Enter}");
    expect(screen.getByRole("dialog", { name: t("handover.confirm.title", { code: "#K7PM" }) })).toBeInTheDocument();
  });

  it("confirms a handover: the items, then complete, then the list reloads and the code clears", async () => {
    const success = vi.spyOn(toast, "success");
    apiMock.post.mockResolvedValue({ data: { message: "Order marked as picked up." } });
    const order = {
      ...pickupK7,
      total: "12.60",
      items: [
        makeOrderItem({ id: 1, product_name: "Kroasani", quantity: "3", unit: "pak", status: "Confirmed" }),
        makeOrderItem({ id: 2, product_name: "Jogurt", quantity: "4", unit: "kom", status: "Confirmed" }),
        makeOrderItem({ id: 3, product_name: "Odbijeno", status: "Rejected" }),
      ],
    };
    renderPage({ today: [order] });
    await waitFor(() => expect(rows()).toHaveLength(1));
    await userEvent.type(codeInput(), "K7");

    await userEvent.click(screen.getByRole("button", { name: t("handover.handOverLabel", { code: "#K7PM" }) }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Restoran Panorama");
    expect(dialog).toHaveTextContent("12,60 KM");
    expect(dialog).toHaveTextContent(t("orders.itemCount", { count: 2 }));
    const items = within(screen.getByTestId("handover-confirm-items")).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual(["Kroasani3 pak", "Jogurt4 kom"]);
    expect(dialog).toHaveTextContent(t("handover.confirm.final"));

    const gets = apiMock.get.mock.calls.length;
    await userEvent.click(within(dialog).getByRole("button", { name: t("handover.handOver") }));

    expect(apiMock.post).toHaveBeenCalledWith("/orders/1/complete");
    expect(success).toHaveBeenCalledWith("Order marked as picked up.");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(codeInput()).toHaveValue("");
    await waitFor(() => expect(apiMock.get.mock.calls.length).toBeGreaterThan(gets));
  });

  it("closes the confirmation with Escape and Odustani without sending", async () => {
    renderPage({ today: [pickupK7] });
    await userEvent.click(await screen.findByRole("button", { name: t("handover.handOverLabel", { code: "#K7PM" }) }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: t("handover.handOverLabel", { code: "#K7PM" }) }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: t("handover.confirm.cancel") }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it("keeps the dialog open and shows the server error", async () => {
    const error = vi.spyOn(toast, "error");
    vi.spyOn(console, "error").mockImplementation(() => {});
    apiMock.post.mockRejectedValue(axiosError(400, "Mark the order as ready first."));
    renderPage({ today: [pickupK7] });

    await userEvent.click(await screen.findByRole("button", { name: t("handover.handOverLabel", { code: "#K7PM" }) }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: t("handover.handOver") }));

    expect(error).toHaveBeenCalledWith("Mark the order as ready first.");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("shows an empty state when nothing is ready", async () => {
    renderPage({ today: [inPreparation] });
    expect(await screen.findByText(t("handover.empty"))).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: new RegExp(t("handover.tabs.today")) })).toHaveTextContent("0");
  });
});

describe("HandoverPage Predano", () => {
  const handedOver = [
    ready({
      id: 11,
      code: "WKB2",
      status: "InDelivery",
      fulfilment_method: "DELIVERY",
      business_name: "Restoran Stari Grad",
      product_name: "Limun",
      total: "42.80",
      picked_up_at: new Date(2026, 11, 3, 10, 51).toISOString(),
    }),
    ready({ id: 12, code: "FJEL", status: "Completed", business_name: "Bistro Javorak", picked_up_at: new Date(2026, 11, 3, 9, 30).toISOString() }),
    ready({ id: 13, code: "3BAD", status: "Completed", fulfilment_method: "DELIVERY", picked_up_at: new Date(2026, 11, 2, 15, 20).toISOString() }),
  ];

  const openHistory = async () => {
    await userEvent.click(await screen.findByRole("tab", { name: t("handover.tabs.history") }));
    return screen.findByRole("table", { name: t("handover.history.table") });
  };

  it("lists the handed-over orders with their status, time and total", async () => {
    renderPage({ completed: handedOver });
    const table = await openHistory();

    const headers = within(table).getAllByRole("columnheader").map((th) => th.textContent);
    expect(headers).toEqual(["code", "restaurant", "products", "status", "handedOver", "total"].map((key) => t(`handover.history.${key}`)));
    const row = within(table).getByTestId("handover-history-11");
    expect(within(row).getByRole("link", { name: "#WKB2" })).toHaveAttribute("href", "/orders/11");
    expect(row).toHaveTextContent("Restoran Stari Grad");
    expect(row).toHaveTextContent("Limun 2 kg");
    expect(row).toHaveTextContent("03.12.2026. 10:51");
    expect(row).toHaveTextContent("42,80 KM");
    expect(within(table).getAllByTestId("handover-status").map((pill) => pill.textContent)).toEqual([
      t("handover.history.statuses.courierPickedUp"),
      t("handover.history.statuses.pickedUp"),
      t("handover.history.statuses.delivered"),
    ]);
  });

  it("asks for today's handovers first, then sends the search and the date", async () => {
    renderPage({ completed: handedOver });
    await openHistory();
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    expect(historyParams()[0]).toMatchObject({ scope: "completed", q: "", date: iso, limit: 12 });

    await userEvent.type(screen.getByRole("searchbox", { name: t("handover.history.searchLabel") }), "javorak");
    await waitFor(() => expect(historyParams().at(-1)).toMatchObject({ q: "javorak", date: iso }), { timeout: 2000 });

    const date = screen.getByRole("textbox", { name: t("handover.history.dateLabel") });
    await userEvent.clear(date);
    await userEvent.type(date, "02.12.2026{Enter}");
    await waitFor(() => expect(historyParams().at(-1)).toMatchObject({ date: "2026-12-02" }), { timeout: 2000 });
  });

  it("pages the history", async () => {
    const many = Array.from({ length: 12 }, (_, i) => ready({ id: 100 + i, code: `A${i}`.padEnd(4, "X"), status: "Completed", picked_up_at: "2030-01-01T10:00:00.000Z" }));
    renderPage({ completed: many, total: 30 });
    await openHistory();
    await userEvent.click(screen.getByRole("button", { name: t("common.loadMore") }));
    await waitFor(() => expect(historyParams().at(-1)).toMatchObject({ limit: 24 }));
  });

  it("says when nothing matches", async () => {
    renderPage({ completed: [] });
    await userEvent.click(await screen.findByRole("tab", { name: t("handover.tabs.history") }));
    expect(await screen.findByText(t("handover.history.noResults"))).toBeInTheDocument();
  });
});
