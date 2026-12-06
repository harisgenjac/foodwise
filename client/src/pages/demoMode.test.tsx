import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import AdminUserDetailsPage from "./admin/AdminUserDetailsPage.js";
import AdminCreateUserPage from "./admin/AdminCreateUserPage.js";
import MyProfilePage from "./MyProfilePage.js";
import { apiMock, makeUser, renderWithProviders, t } from "../test/utils.js";
import type { User } from "../types/index.js";

// The public demo site (GET /api/config says demoMode): the seeded demo accounts' login and access
// controls are shown but locked with the "not available" tooltip, new accounts get a temporary
// password, and an emailed action says no email went out. Outside demo mode nothing changes.
const DEMO_CONFIG = {
  demoMode: true,
  demo: {
    accounts: [],
    password: "demo-lozinka-1",
    protectedEmails: ["demo.trgovina@josvrijedi.ba", "demo.admin@josvrijedi.ba"],
  },
};

const admin = makeUser({ id: 1, role: "ADMIN", email: "visitor-admin@test.com" });
const counts = { products: 0, active_products: 0, orders: 0, pending_orders: 0, completed_orders: 0, donations: 0 };
const seededStore = makeUser({
  id: 5,
  role: "STORE",
  email: "demo.trgovina@josvrijedi.ba",
  business_name: "Market Zeleni Ugao",
  last_login_at: null,
});
const visitorStore = makeUser({ id: 6, role: "STORE", email: "nova@test.com", business_name: "Nova", last_login_at: null });

const renderUserDetails = (user: User, config: unknown) =>
  renderWithProviders(<AdminUserDetailsPage />, {
    route: `/admin/users/${user.id}`,
    path: "/admin/users/:id",
    user: admin,
    get: { [`/admin/users/${user.id}`]: { user, counts, actions: [] }, "/config": { config } },
  });

describe("demo mode: admin user details", () => {
  const LOCKED = [
    "admin.userDetails.setPassword",
    "admin.userDetails.sendResetLink",
    "admin.userDetails.resendInvitation",
    "admin.userDetails.block",
  ];

  it("locks a seeded account's login and access actions with the tooltip", async () => {
    renderUserDetails(seededStore, DEMO_CONFIG);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: t("admin.userDetails.block") })).toHaveAttribute("aria-disabled", "true"),
    );
    for (const key of LOCKED) {
      const button = screen.getByRole("button", { name: t(key) });
      expect(button).toHaveAttribute("aria-disabled", "true");
      expect(button).toHaveAccessibleDescription(t("demo.notAvailable"));
      await userEvent.click(button);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    }
    // Editing the profile stays allowed.
    expect(screen.getByRole("button", { name: t("admin.userDetails.editProfile") })).not.toHaveAttribute("aria-disabled");
  });

  it("leaves accounts visitors created alone, and says no email went out", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Pozivnica je poslana." } });
    const success = vi.spyOn(toast, "success");
    renderUserDetails(visitorStore, DEMO_CONFIG);
    const invite = await screen.findByRole("button", { name: t("admin.userDetails.resendInvitation") });
    expect(invite).not.toHaveAttribute("aria-disabled");
    await userEvent.click(invite);
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: t("admin.userDetails.confirmSend") }));
    await waitFor(() => expect(success).toHaveBeenCalledWith(`Pozivnica je poslana. ${t("demo.noEmail")}`));
  });

  it("locks nothing outside demo mode", async () => {
    renderUserDetails(seededStore, { demoMode: false });
    for (const key of LOCKED) {
      expect(await screen.findByRole("button", { name: t(key) })).not.toHaveAttribute("aria-disabled");
    }
  });
});

describe("demo mode: new accounts", () => {
  const renderCreate = (config: unknown) =>
    renderWithProviders(<AdminCreateUserPage />, {
      route: "/admin/users/new",
      path: "/admin/users/new",
      user: admin,
      get: { "/config": { config } },
    });

  it("offers only a temporary password, with a note that no email is sent", async () => {
    renderCreate(DEMO_CONFIG);
    const password = await screen.findByRole("radio", { name: new RegExp(t("admin.createUser.methods.PASSWORD.title")) });
    await waitFor(() => expect(password).toHaveAttribute("aria-checked", "true"));
    const invite = screen.getByRole("radio", { name: new RegExp(t("admin.createUser.methods.INVITE.title")) });
    expect(invite).toHaveAttribute("aria-disabled", "true");
    expect(invite).toHaveAccessibleDescription(t("demo.notAvailable"));
    await userEvent.click(invite);
    expect(password).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(t("demo.noEmail"))).toBeInTheDocument();
  });

  it("invites by default outside demo mode", async () => {
    renderCreate({ demoMode: false });
    const invite = await screen.findByRole("radio", { name: new RegExp(t("admin.createUser.methods.INVITE.title")) });
    expect(invite).toHaveAttribute("aria-checked", "true");
    expect(invite).not.toHaveAttribute("aria-disabled");
    expect(screen.queryByText(t("demo.noEmail"))).not.toBeInTheDocument();
  });
});

describe("demo mode: own password", () => {
  it("is locked for a seeded account", async () => {
    const seededAdmin = makeUser({ id: 2, role: "ADMIN", email: "demo.admin@josvrijedi.ba" });
    renderWithProviders(<MyProfilePage />, {
      route: "/my-profile",
      path: "/my-profile",
      user: seededAdmin,
      get: { "/config": { config: DEMO_CONFIG } },
    });
    // The button is rendered again once the config arrives.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: t("user.changePassword") })).toHaveAttribute("aria-disabled", "true"),
    );
    const button = screen.getByRole("button", { name: t("user.changePassword") });
    expect(screen.getByText(t("demo.notAvailable"), { selector: "p" })).toBeInTheDocument();
    expect(screen.getByLabelText(t("user.currentPassword"))).toBeDisabled();
    await userEvent.click(button);
    expect(apiMock.put).not.toHaveBeenCalled();
  });
});
