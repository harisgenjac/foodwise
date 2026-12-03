import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import PickupsPage from "./PickupsPage.js";
import { apiMock, axiosError, makeOrder, makeOrderItem, makeUser, renderWithProviders, t } from "../test/utils.js";
import type { Order } from "../types/index.js";

// An order of one product, named on its card ("Piletina 2 kg").
const pickup = ({ product_name = "Piletina", ...overrides }: Partial<Order> & { product_name?: string }) =>
  makeOrder({ ...overrides, items: [makeOrderItem({ product_name })] });

const COUNTS = { today: 2, upcoming: 1, completed: 3 };

// Answers each scope with its own list and records the scopes asked for.
const renderPage = (lists: Partial<Record<"today" | "upcoming" | "completed", Order[]>>) => {
  const scopes: string[] = [];
  renderWithProviders(<PickupsPage />, {
    route: "/pickups",
    path: "/pickups",
    user: makeUser({ role: "STORE" }),
    get: {
      "/orders/pickups": (params: unknown) => {
        const { scope } = params as { scope: "today" | "upcoming" | "completed" };
        scopes.push(scope);
        return { orders: lists[scope] ?? [] };
      },
      "/orders/pickups/counts": { counts: COUNTS },
    },
  });
  return scopes;
};

// Both marked ready in Priprema, so they can be handed over.
const PREPARED = { prepared_at: "2030-01-01T08:00:00.000Z", in_preparation: true };
const earlier = { ...pickup({ id: 1, status: "Confirmed", product_name: "Piletina", business_name: "Bistro Ukus" }), ...PREPARED };
const onTime = { ...pickup({ id: 2, status: "Confirmed", product_name: "Mlijeko" }), ...PREPARED };

describe("PickupsPage", () => {
  // A missed pickup is cancelled at midnight: Today is one section, nothing is late.
  it("opens on today's pickups in one section, without a late state", async () => {
    const scopes = renderPage({ today: [earlier, onTime] });

    expect(await screen.findByText(/Piletina/)).toBeInTheDocument();
    expect(scopes[0]).toBe("today");
    expect(screen.getByRole("tab", { name: new RegExp(t("pickups.tabs.today")) })).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
    expect(within(screen.getByRole("heading", { level: 2 })).getByText("2")).toBeInTheDocument();
    expect(screen.getByText(/Mlijeko/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: t("pickups.completeButton") })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: t("orders.cancelButton") })).not.toBeInTheDocument();
  });

  it("disables the hand-over of a pickup not marked ready and points to Priprema", async () => {
    renderPage({ today: [{ ...onTime, prepared_at: null }] });
    expect(await screen.findByRole("button", { name: t("pickups.completeButton") })).toBeDisabled();
    expect(screen.getByTestId("prepare-first")).toHaveTextContent(t("packing.prepareFirst"));
    expect(screen.getByRole("link", { name: t("packing.openInPreparation") })).toHaveAttribute("href", `/packing?order=${onTime.code}`);
  });

  it("links to Priprema", async () => {
    renderPage({ today: [onTime] });
    expect(await screen.findByRole("link", { name: new RegExp(t("pickups.packingLink")) })).toHaveAttribute(
      "href",
      "/packing",
    );
  });

  it("loads another scope when a tab is chosen", async () => {
    const scopes = renderPage({ upcoming: [pickup({ status: "Confirmed", product_name: "Hljeb" })] });

    await screen.findByText(t("pickups.empty.todayTitle"));
    await userEvent.click(screen.getByRole("tab", { name: new RegExp(t("pickups.tabs.upcoming")) }));

    expect(await screen.findByText(/Hljeb/)).toBeInTheDocument();
    expect(scopes).toContain("upcoming");
  });

  it("shows the tab counts from the server", async () => {
    renderPage({});
    const completedTab = await screen.findByRole("tab", { name: new RegExp(t("pickups.tabs.completed")) });
    await waitFor(() => expect(completedTab).toHaveTextContent("3"));
  });

  it("lets the store confirm a pickup and reloads the list and the counts", async () => {
    const success = vi.spyOn(toast, "success");
    apiMock.post.mockResolvedValue({ data: { message: "Order marked as picked up." } });
    renderPage({ today: [onTime] });

    await userEvent.click(await screen.findByRole("button", { name: t("pickups.completeButton") }));
    const dialog = screen.getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: t("pickups.confirmCompleteButton") }));

    expect(apiMock.post).toHaveBeenCalledWith("/orders/2/complete");
    expect(success).toHaveBeenCalledWith("Order marked as picked up.");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(apiMock.get.mock.calls.filter(([url]) => url === "/orders/pickups/counts")).toHaveLength(2);
  });

  it("keeps the dialog open and shows the server error when the action fails", async () => {
    const error = vi.spyOn(toast, "error");
    vi.spyOn(console, "error").mockImplementation(() => {});
    apiMock.post.mockRejectedValue(axiosError(400, "Only accepted orders can be marked as picked up."));
    renderPage({ today: [earlier] });

    await userEvent.click(await screen.findByRole("button", { name: t("pickups.completeButton") }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: t("pickups.confirmCompleteButton") }));

    expect(error).toHaveBeenCalledWith("Only accepted orders can be marked as picked up.");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("shows that the courier collects a delivery order instead of the pickup buttons", async () => {
    renderPage({ today: [pickup({ id: 3, status: "Confirmed", fulfilment_method: "DELIVERY", product_name: "Sir" })] });

    expect(await screen.findByText(t("pickups.courierCollects"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("pickups.completeButton") })).not.toBeInTheDocument();
  });

  it("shows the store when the courier took a delivery", async () => {
    const pickedUpAt = new Date();
    renderPage({
      completed: [pickup({ status: "InDelivery", fulfilment_method: "DELIVERY", product_name: "Sir", picked_up_at: pickedUpAt.toISOString() })],
    });

    await userEvent.click(await screen.findByRole("tab", { name: new RegExp(t("pickups.tabs.completed")) }));
    expect(await screen.findByText(/Sir/)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(t("pickups.courierPickedUpAt", { date: "" }).trim()))).toBeInTheDocument();
  });

  it("shows when a completed order was picked up", async () => {
    renderPage({
      completed: [pickup({ status: "Completed", product_name: "Sir", picked_up_at: new Date().toISOString() })],
    });

    await userEvent.click(await screen.findByRole("tab", { name: new RegExp(t("pickups.tabs.completed")) }));
    expect(await screen.findByText(/Sir/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: new RegExp(t("pickups.sections.today")) })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("pickups.completeButton") })).not.toBeInTheDocument();
  });
});

describe("PickupsPage tab switching", () => {
  type Scope = "today" | "upcoming" | "completed";
  const lists: Record<Scope, Order[]> = {
    today: [pickup({ id: 11, status: "Confirmed", product_name: "Danas jogurt" })],
    upcoming: [pickup({ id: 21, status: "Confirmed", product_name: "Sutra hljeb" })],
    completed: [
      pickup({ id: 31, status: "Completed", product_name: "Preuzet sir", picked_up_at: new Date().toISOString() }),
    ],
  };

  // Every pickups request waits until the test answers it, so the test decides the order responses arrive in.
  const renderControlled = () => {
    const pending: { scope: Scope; respond: () => void }[] = [];
    const requested: Scope[] = [];
    renderWithProviders(<PickupsPage />, {
      route: "/pickups",
      path: "/pickups",
      user: makeUser({ role: "STORE" }),
      get: {
        "/orders/pickups": (params: unknown) => {
          const { scope } = params as { scope: Scope };
          requested.push(scope);
          return new Promise((resolve) => {
            pending.push({ scope, respond: () => resolve({ orders: lists[scope] }) });
          });
        },
        "/orders/pickups/counts": { counts: COUNTS },
      },
    });
    // Answers the oldest unanswered request for the scope.
    const respond = async (scope: Scope) => {
      await waitFor(() => expect(pending.some((p) => p.scope === scope)).toBe(true));
      const index = pending.findIndex((p) => p.scope === scope);
      pending.splice(index, 1)[0]!.respond();
    };
    // Whether a request for the scope has gone out.
    const sent = (scope: Scope) => requested.includes(scope);
    return { respond, sent };
  };

  const openTab = async (name: string) =>
    userEvent.click(await screen.findByRole("tab", { name: new RegExp(name) }));

  it("shows Upcoming when the Picked up response arrives after it", async () => {
    const { respond, sent } = renderControlled();
    await respond("today");
    expect(await screen.findByText(/Danas jogurt/)).toBeInTheDocument();

    await openTab(t("pickups.tabs.completed"));
    // The Picked up request is out; switching away before it answers.
    await waitFor(() => expect(sent("completed")).toBe(true));
    await openTab(t("pickups.tabs.upcoming"));
    await respond("upcoming");
    await respond("completed");

    expect(await screen.findByText(/Sutra hljeb/)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText(/Preuzet sir/)).not.toBeInTheDocument();
  });

  it("shows Today when the Picked up response arrives after it", async () => {
    const { respond, sent } = renderControlled();
    await respond("today");
    await screen.findByText(/Danas jogurt/);

    await openTab(t("pickups.tabs.completed"));
    await waitFor(() => expect(sent("completed")).toBe(true));
    await openTab(t("pickups.tabs.today"));
    await respond("today");
    await respond("completed");

    expect(await screen.findByText(/Danas jogurt/)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText(/Preuzet sir/)).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: new RegExp(t("pickups.tabs.today")) })).toHaveAttribute("aria-selected", "true");
  });

  it("keeps Today after several switches when the earlier tabs answer last", async () => {
    const { respond, sent } = renderControlled();
    await respond("today");
    await screen.findByText(/Danas jogurt/);

    await openTab(t("pickups.tabs.completed"));
    await waitFor(() => expect(sent("completed")).toBe(true));
    await openTab(t("pickups.tabs.upcoming"));
    await waitFor(() => expect(sent("upcoming")).toBe(true));
    await openTab(t("pickups.tabs.today"));
    await respond("today");
    await respond("upcoming");
    await respond("completed");

    expect(await screen.findByText(/Danas jogurt/)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText(/Sutra hljeb/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Preuzet sir/)).not.toBeInTheDocument();
  });

  it("shows the loading state, not the previous tab's list, while a tab loads", async () => {
    const { respond, sent } = renderControlled();
    await respond("today");
    await screen.findByText(/Danas jogurt/);

    await openTab(t("pickups.tabs.completed"));
    await respond("completed");
    await screen.findByText(/Preuzet sir/);

    await openTab(t("pickups.tabs.upcoming"));
    expect(screen.queryByText(/Preuzet sir/)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
    // The tabs stay usable while the list loads.
    expect(screen.getByRole("tab", { name: new RegExp(t("pickups.tabs.upcoming")) })).toHaveAttribute("aria-selected", "true");

    await respond("upcoming");
    expect(await screen.findByText(/Sutra hljeb/)).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

describe("PickupsPage paging", () => {
  const completed = (count: number) =>
    Array.from({ length: count }, (_, i) =>
      pickup({
        id: 100 + i,
        status: "Completed",
        product_name: `Preuzeto ${i + 1}`,
        picked_up_at: "2030-01-01T10:00:00.000Z",
      }),
    );
  const pickupParams = () =>
    apiMock.get.mock.calls.filter(([url]) => url === "/orders/pickups").map(([, config]) => config?.params);

  const renderPaged = () =>
    renderWithProviders(<PickupsPage />, {
      route: "/pickups",
      path: "/pickups",
      user: makeUser({ role: "STORE" }),
      get: {
        "/orders/pickups": (params: { scope: string; limit?: number }) =>
          params.scope === "completed"
            ? { orders: completed(Math.min(params.limit ?? 30, 30)), total: 30 }
            : { orders: [earlier, onTime] },
        "/orders/pickups/counts": { counts: COUNTS },
      },
    });

  it("asks for today without a limit and pages only the picked-up history", async () => {
    renderPaged();
    expect(await screen.findByText(/Piletina/)).toBeInTheDocument();
    expect(pickupParams()[0]).not.toHaveProperty("limit");
    expect(screen.queryByRole("button", { name: t("common.loadMore") })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: new RegExp(t("pickups.tabs.completed")) }));
    expect(await screen.findByText(/Preuzeto 12/)).toBeInTheDocument();
    expect(screen.queryByText(/Preuzeto 13/)).not.toBeInTheDocument();
    expect(pickupParams().at(-1)).toMatchObject({ scope: "completed", limit: 12 });

    await userEvent.click(screen.getByRole("button", { name: t("common.loadMore") }));
    expect(await screen.findByText(/Preuzeto 24/)).toBeInTheDocument();
    expect(pickupParams().at(-1)).toMatchObject({ limit: 24 });
  });

  it("shows day counts on today but not on the paged history", async () => {
    renderPaged();
    const todayHeading = await screen.findByRole("heading", { name: new RegExp(t("pickups.sections.today")) });
    expect(within(todayHeading).getByText("2")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: new RegExp(t("pickups.tabs.completed")) }));
    await screen.findByText(/Preuzeto 12/);
    for (const heading of screen.getAllByRole("heading", { level: 2 })) {
      expect(heading.textContent).not.toMatch(/\d+$/);
    }
  });
});
