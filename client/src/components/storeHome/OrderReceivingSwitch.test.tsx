import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import OrderReceivingSwitch from "./OrderReceivingSwitch.js";
import { apiMock, axiosError, makeUser, renderWithProviders, t } from "../../test/utils.js";

const STORE = makeUser({ role: "STORE" });
const renderSwitch = (pause: { orders_paused: boolean; orders_paused_until: string | null }) =>
  renderWithProviders(<OrderReceivingSwitch />, { user: STORE, get: { "/users/me": { user: { ...STORE, ...pause } } } });

const theSwitch = () => screen.getByRole("switch", { name: t("storeHome.hero.receiving") });

describe("OrderReceivingSwitch", () => {
  it("pauses new orders for the chosen time and saves at once", async () => {
    const success = vi.spyOn(toast, "success");
    apiMock.patch.mockResolvedValue({
      data: { message: "Orders paused.", settings: { orders_paused: true, orders_paused_until: "2099-01-01T12:00:00.000Z" } },
    });
    renderSwitch({ orders_paused: false, orders_paused_until: null });
    await waitFor(() => expect(theSwitch()).toBeEnabled());
    expect(theSwitch()).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("hero-orders")).toHaveTextContent(t("storeHome.hero.receiving"));
    expect(theSwitch()).toHaveAccessibleDescription(t("profile.orders.active"));

    await userEvent.click(theSwitch());
    const dialog = screen.getByRole("dialog", { name: t("orderPause.modalTitle") });
    await userEvent.click(within(dialog).getByRole("radio", { name: t("orderPause.options.2h") }));
    await userEvent.click(within(dialog).getByRole("button", { name: t("orderPause.confirm") }));

    expect(apiMock.patch).toHaveBeenCalledWith("/users/me/order-settings", {
      orders_paused: true,
      orders_paused_until: expect.any(String),
    });
    const body = apiMock.patch.mock.calls[0]![1] as { orders_paused_until: string };
    const until = new Date(body.orders_paused_until).getTime();
    expect(Math.abs(until - (Date.now() + 2 * 60 * 60 * 1000))).toBeLessThan(60_000);
    await waitFor(() => expect(theSwitch()).toHaveAttribute("aria-checked", "false"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(success).toHaveBeenCalledWith("Orders paused.");
  });

  it("shows until when it is paused and resumes with one tap", async () => {
    apiMock.patch.mockResolvedValue({
      data: { message: "Orders resumed.", settings: { orders_paused: false, orders_paused_until: null } },
    });
    renderSwitch({ orders_paused: true, orders_paused_until: null });
    await waitFor(() => expect(theSwitch()).toBeEnabled());
    expect(theSwitch()).toHaveAttribute("aria-checked", "false");
    // The pill says it is paused; how long is the switch's description.
    expect(screen.getByTestId("hero-orders")).toHaveTextContent(t("storeHome.hero.paused"));
    expect(theSwitch()).toHaveAccessibleDescription(t("profile.orders.pausedChip", { until: t("orderPause.untilResumed") }));

    await userEvent.click(theSwitch());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(apiMock.patch).toHaveBeenCalledWith("/users/me/order-settings", { orders_paused: false, orders_paused_until: null });
    await waitFor(() => expect(theSwitch()).toHaveAttribute("aria-checked", "true"));
  });

  it("keeps the old state when the save fails", async () => {
    const failure = vi.spyOn(toast, "error");
    apiMock.patch.mockRejectedValue(axiosError(500, "Postavke narudžbi nisu sačuvane."));
    renderSwitch({ orders_paused: true, orders_paused_until: null });
    await waitFor(() => expect(theSwitch()).toBeEnabled());
    await userEvent.click(theSwitch());
    await waitFor(() => expect(failure).toHaveBeenCalledWith("Postavke narudžbi nisu sačuvane."));
    expect(theSwitch()).toHaveAttribute("aria-checked", "false");
  });
});

describe("OrderReceivingSwitch on a phone", () => {
  it("shows the short label and keeps the switch's name in both states", async () => {
    renderSwitch({ orders_paused: true, orders_paused_until: null });
    await waitFor(() => expect(theSwitch()).toBeEnabled());
    // The phone pill says only "Narudžbe" (the colours tell the state); the switch keeps its full name.
    expect(screen.getByText(t("storeHome.hero.ordersShort"))).toHaveClass("sm:hidden");
    expect(screen.getByText(t("storeHome.hero.paused"))).toHaveClass("hidden", "sm:inline");
    expect(theSwitch()).toHaveAttribute("aria-label", "Primam narudžbe");
    expect(theSwitch()).toHaveAttribute("aria-checked", "false");
  });
});
