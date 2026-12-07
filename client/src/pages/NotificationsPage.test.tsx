import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import NotificationsPage from "./NotificationsPage.js";
import { NotificationsProvider } from "../context/NotificationsContext.js";
import { apiMock, makeNotification, makeUser, renderWithProviders, t } from "../test/utils.js";

const renderPage = () => {
  apiMock.delete.mockResolvedValue({ data: {} });
  return renderWithProviders(
    <NotificationsProvider>
      <NotificationsPage />
    </NotificationsProvider>,
    {
      route: "/notifications",
      path: "/notifications",
      user: makeUser({ role: "STORE" }),
      get: {
        "/notifications": {
          notifications: [makeNotification({ id: 1, is_read: false }), makeNotification({ id: 2, is_read: true })],
          unreadCount: 1,
        },
      },
    },
  );
};

const openDeleteRead = async () => {
  renderPage();
  await userEvent.click(await screen.findByRole("button", { name: t("notifications.deleteRead") }));
  return screen.getByRole("dialog", { name: t("notifications.deleteReadConfirmation") });
};

describe("NotificationsPage: delete read", () => {
  it("asks first and deletes nothing after cancelling", async () => {
    const dialog = await openDeleteRead();
    expect(dialog).toHaveTextContent(t("notifications.deleteReadConfirmationText"));
    expect(within(dialog).getByRole("button", { name: t("common.cancel") })).toHaveFocus();

    await userEvent.click(within(dialog).getByRole("button", { name: t("common.cancel") }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(apiMock.delete).not.toHaveBeenCalled();
  });

  it("deletes the read notifications once confirmed", async () => {
    const dialog = await openDeleteRead();
    await userEvent.click(within(dialog).getByRole("button", { name: t("notifications.deleteRead") }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(apiMock.delete).toHaveBeenCalledWith("/notifications/read"));
  });
});

describe("NotificationsPage: layout", () => {
  it("has the page header with the unread count and the actions as pills", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { level: 1, name: t("notifications.title") })).toBeInTheDocument();
    expect(screen.getByTestId("notifications-unread-count")).toHaveTextContent(t("notifications.unreadCount", { count: 1 }));
    expect(screen.getByRole("button", { name: t("notifications.markAllRead") })).toHaveClass("rounded-full", "border-brand-800");
    // The destructive red-outline pill.
    expect(screen.getByRole("button", { name: t("notifications.deleteRead") })).toHaveClass("rounded-full", "border-danger-300", "text-danger-700");
  });

  it("marks unread rows with a 'Novo' pill, not only a colour", async () => {
    renderPage();

    const rows = await screen.findAllByTestId("notification-row");
    expect(rows).toHaveLength(2);
    const unread = rows.find((row) => row.dataset.unread === "true")!;
    const read = rows.find((row) => row.dataset.unread === "false")!;
    expect(within(unread).getByText(t("notifications.newBadge"))).toBeInTheDocument();
    expect(within(read).queryByText(t("notifications.newBadge"))).not.toBeInTheDocument();
    // Every row's delete is an icon button with its name and the tooltip.
    expect(within(read).getByRole("button", { name: t("notifications.delete") })).toBeInTheDocument();
    expect(within(read).getByRole("tooltip", { hidden: true })).toHaveTextContent(t("notifications.delete"));
  });

  it("filters to the unread ones with the tabs", async () => {
    renderPage();

    await userEvent.click(await screen.findByRole("tab", { name: new RegExp(t("notifications.unread")) }));

    expect(screen.getByRole("tab", { name: new RegExp(t("notifications.unread")) })).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByTestId("notification-row")).toHaveLength(1);
  });

  it("shows the empty card without notifications", async () => {
    renderWithProviders(
      <NotificationsProvider>
        <NotificationsPage />
      </NotificationsProvider>,
      {
        route: "/notifications",
        path: "/notifications",
        user: makeUser({ role: "STORE" }),
        get: { "/notifications": { notifications: [], unreadCount: 0 } },
      },
    );

    expect(await screen.findByTestId("notifications-empty")).toHaveTextContent(t("notifications.noNotificationsTitle"));
    expect(screen.queryByRole("button", { name: t("notifications.markAllRead") })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("notifications.deleteRead") })).not.toBeInTheDocument();
  });
});
