import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PreparationPage from "./PreparationPage.js";
import { apiMock, makeOrder, makeOrderItem, makeUser, renderWithProviders, t } from "../test/utils.js";
import { inMinutes as minutesFromNow } from "../test/clock.js";
import { formatClock } from "../utils/delivery.js";
import type { PackingOrder } from "../types/index.js";

const STORE = makeUser({ id: 2, role: "STORE", business_name: "Market Centar" });
// From the frozen test clock (test/clock.ts), so the fixtures below agree with the page.
const inMinutes = (minutes: number) => minutesFromNow(minutes).toISOString();

const packingOrder = (overrides: Partial<PackingOrder>): PackingOrder => ({
  ...makeOrder({ status: "Confirmed", accepted_count: 1 }),
  ready_time: inMinutes(120),
  prepared_at: null,
  in_preparation: true,
  ...overrides,
});

// Soon (orange): a pickup with a rejected line and a reduced one.
const soon = packingOrder({
  id: 1,
  code: "AAAA",
  business_name: "Bistro Ukus",
  party_phone: "061111111",
  ready_time: inMinutes(10),
  items: [
    makeOrderItem({ id: 11, product_name: "Piletina", quantity: "3", ordered_quantity: "5", unit: "kg", status: "Confirmed" }),
    makeOrderItem({ id: 12, product_name: "Jogurt", quantity: "4", unit: "kom", status: "Rejected" }),
    makeOrderItem({ id: 13, product_name: "Hljeb", quantity: "2", unit: "kom", status: "Confirmed" }),
  ],
});

const later = packingOrder({
  id: 2,
  code: "BBBB",
  fulfilment_method: "DELIVERY",
  business_name: "Restoran Most",
  ready_time: inMinutes(125),
  items: [makeOrderItem({ id: 21, product_name: "Mlijeko", quantity: "6", unit: "l", status: "Confirmed" })],
});

const ready = packingOrder({
  id: 3,
  code: "CCCC",
  business_name: "Restoran Panorama",
  ready_time: inMinutes(200),
  prepared_at: "2030-01-01T09:15:00.000Z",
  items: [makeOrderItem({ id: 31, product_name: "Kroasani", quantity: "3", unit: "pak", status: "Confirmed" })],
});

const renderPage = (orders: PackingOrder[], route = "/packing") =>
  renderWithProviders(<PreparationPage />, {
    route,
    path: "/packing",
    user: STORE,
    get: { "/orders/packing": { orders } },
  });

const rows = () => screen.getAllByTestId("preparation-row");
const card = () => screen.getByTestId("preparation-order");

beforeEach(() => {
  localStorage.clear();
});

describe("PreparationPage", () => {
  it("lists today's orders in two tabs and selects the first order of the tab", async () => {
    renderPage([soon, later, ready]);

    expect(screen.getByRole("heading", { level: 1, name: t("packing.title") })).toBeInTheDocument();
    const preparing = await screen.findByRole("tab", { name: new RegExp(t("packing.tabs.preparing")) });
    expect(preparing).toHaveAttribute("aria-selected", "true");
    expect(preparing).toHaveTextContent("2");
    expect(rows()).toHaveLength(2);
    expect(rows()[0]).toHaveTextContent("#AAAA");
    expect(rows()[0]).toHaveTextContent(t("packing.forPickup"));
    expect(rows()[1]).toHaveTextContent(t("packing.forCourier"));
    // The rejected line is not prepared: 0 of 2.
    expect(rows()[0]).toHaveTextContent(t("packing.progress", { checked: 0, total: 2 }));
    await waitFor(() => expect(rows()[0]).toHaveAttribute("aria-pressed", "true"));
    // Less than 15 minutes left: the time box is orange.
    expect(within(rows()[0]!).getByText(formatClock(soon.ready_time)).parentElement).toHaveClass("bg-accent-700");
    expect(within(rows()[1]!).getByText(formatClock(later.ready_time)).parentElement).toHaveClass("bg-brand-50");

    expect(within(card()).getByRole("link", { name: /#AAAA/ })).toHaveAttribute("href", "/orders/1");
    expect(within(card()).getByRole("link", { name: "061111111" })).toHaveAttribute("href", "tel:061111111");
    expect(within(card()).queryByText("Jogurt")).not.toBeInTheDocument();
    expect(within(card()).getByText(t("packing.reduced", { amount: "5 kg" }))).toBeInTheDocument();

    await userEvent.click(rows()[1]!);
    expect(within(card()).getByRole("link", { name: /#BBBB/ })).toBeInTheDocument();
    expect(within(card()).getByText(t("packing.methodDelivery"))).toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: new RegExp(t("packing.tabs.ready")) }));
    expect(rows()).toHaveLength(1);
    expect(within(card()).getByRole("link", { name: /#CCCC/ })).toBeInTheDocument();
    expect(within(card()).getByText(t("packing.readySince", { time: formatClock(ready.prepared_at!) }))).toBeInTheDocument();
    expect(within(card()).getByRole("button", { name: t("packing.unready") })).toBeInTheDocument();
  });

  it("shows the empty text of each tab", async () => {
    renderPage([ready]);
    expect(await screen.findByText(t("packing.emptyPreparing"))).toBeInTheDocument();
  });

  it("opens the order of ?order=CODE on its tab", async () => {
    renderPage([soon, later, ready], "/packing?order=CCCC");
    await waitFor(() => expect(within(card()).getByRole("link", { name: /#CCCC/ })).toBeInTheDocument());
    expect(screen.getByRole("tab", { name: new RegExp(t("packing.tabs.ready")) })).toHaveAttribute("aria-selected", "true");
  });

  it("keeps the checks in this browser and enables Spremno once every item is checked", async () => {
    const view = renderPage([soon]);
    const markReady = await screen.findByRole("button", { name: t("packing.markReady") });
    expect(markReady).toBeDisabled();

    await userEvent.click(screen.getByRole("checkbox", { name: t("packing.itemCheck", { name: "Piletina" }) }));
    expect(JSON.parse(localStorage.getItem("jv.preparation.1")!)).toEqual([11]);
    expect(rows()[0]).toHaveTextContent(t("packing.progress", { checked: 1, total: 2 }));
    expect(markReady).toBeDisabled();

    // The checks survive a reload.
    view.unmount();
    renderPage([soon]);
    expect(await screen.findByRole("checkbox", { name: t("packing.itemCheck", { name: "Piletina" }) })).toBeChecked();
    await userEvent.click(screen.getByRole("checkbox", { name: t("packing.itemCheck", { name: "Hljeb" }) }));
    expect(screen.getByRole("button", { name: t("packing.markReady") })).toBeEnabled();
  });

  it("forgets the checks of orders that left Priprema", async () => {
    localStorage.setItem("jv.preparation.99", "[1]");
    renderPage([soon]);
    await screen.findByTestId("preparation-order");
    expect(localStorage.getItem("jv.preparation.99")).toBeNull();
  });

  it("marks the order ready on the server and clears its checks", async () => {
    localStorage.setItem("jv.preparation.1", "[11,13]");
    apiMock.post.mockResolvedValueOnce({ data: { message: "Order marked as ready." } });
    renderPage([soon, later]);

    await userEvent.click(await screen.findByRole("button", { name: t("packing.markReady") }));
    expect(apiMock.post).toHaveBeenCalledWith("/orders/1/prepared");
    await waitFor(() => expect(localStorage.getItem("jv.preparation.1")).toBeNull());
  });

  it("moves a ready order back with every item checked", async () => {
    apiMock.delete.mockResolvedValueOnce({ data: { message: "Order moved back to preparation." } });
    renderPage([ready]);

    await userEvent.click(await screen.findByRole("tab", { name: new RegExp(t("packing.tabs.ready")) }));
    await userEvent.click(within(card()).getByRole("button", { name: t("packing.unready") }));
    expect(apiMock.delete).toHaveBeenCalledWith("/orders/3/prepared");
    await waitFor(() => expect(JSON.parse(localStorage.getItem("jv.preparation.3")!)).toEqual([31]));
  });

  it("prints the A4 list or the bag label of the selected order from the keyboard-accessible menu", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    renderPage([soon]);

    const trigger = await screen.findByRole("button", { name: new RegExp(t("packing.print")) });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    trigger.focus();
    await userEvent.keyboard("{ArrowDown}");
    const menu = screen.getByRole("menu", { name: t("packing.printMenu") });
    expect(within(menu).getAllByRole("menuitem")[0]).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(print).toHaveBeenCalledTimes(1);
    const list = screen.getByTestId("print-list");
    expect(list).toHaveTextContent(t("packing.list.title"));
    expect(list).toHaveTextContent("#AAAA");
    expect(list).toHaveTextContent(t("packing.list.reduced", { amount: "5 kg" }));
    expect(list).toHaveTextContent("Market Centar");
    act(() => {
      window.dispatchEvent(new Event("afterprint"));
    });
    expect(screen.queryByTestId("print-list")).not.toBeInTheDocument();

    await userEvent.click(trigger);
    await userEvent.click(screen.getByRole("menuitem", { name: new RegExp(t("packing.printLabel")) }));
    expect(print).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("print-label")).toHaveTextContent(t("packing.label.items", { count: 2 }));
    print.mockRestore();
  });

  it("shows the empty state without orders", async () => {
    renderPage([]);
    expect(await screen.findByText(t("packing.emptyTitle"))).toBeInTheDocument();
  });
});
