import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import CompanyBranchesPage from "./CompanyBranchesPage.js";
import CompanyCreateBranchPage from "./CompanyCreateBranchPage.js";
import CompanyBranchDetailsPage from "./CompanyBranchDetailsPage.js";
import { apiMock, axiosError, makeOrder, makeOrderItem, makeProduct, makeUser, renderWithProviders, t } from "../../test/utils.js";
import type { Branch, BranchDetails, Company } from "../../types/index.js";

const hq = makeUser({ id: 9, role: "COMPANY", company_id: 3, company_name: "Zornik d.o.o.", phone: "035 000" });

const company: Company = {
  id: 3,
  name: "Zornik d.o.o.",
  description: "Lanac",
  logo_url: "/uploads/logos/company-3.png",
  branch_count: 2,
  active_branch_count: 1,
};

const visoko: Branch = {
  id: 21,
  business_name: "Zornik Visoko",
  city: "Visoko",
  address: "Alije Izetbegovića 22",
  email: "zornik.visoko@test.com",
  status: "active",
  active_products: 4,
  pending_orders: 1,
  created_at: "2026-10-01T10:00:00.000Z",
  plan_name: "Standard",
  credits_total: 50,
  credits_used: 6,
};

const details = (overrides: Partial<BranchDetails["branch"]> = {}): BranchDetails => ({
  branch: {
    id: 21,
    email: "zornik.visoko@test.com",
    first_name: "Mirza",
    last_name: "Hadžić",
    business_name: "Zornik Visoko",
    city_id: 1,
    city: "Sarajevo",
    address: "Alije Izetbegovića 22",
    phone: "032 400",
    opening_schedule: null,
    pickup_schedule: null,
    logo_url: "/uploads/logos/company-3.png",
    description: "Lanac",
    status: "active",
    deactivated_at: null,
    deactivated_by_email: null,
    must_change_password: false,
    last_login_at: "2026-10-02T08:00:00.000Z",
    created_at: "2026-10-01T10:00:00.000Z",
    ...overrides,
  },
  stats: {
    active_products: 4,
    pending_orders: 1,
    orders_this_month: 9,
    completed_this_month: 7,
    saved_this_month: { kg: 12.5, l: 0, pieces: 3 },
    value_this_month: 40,
  },
});

describe("CompanyBranchesPage", () => {
  const renderPage = (respond: (params: unknown) => unknown) =>
    renderWithProviders(<CompanyBranchesPage />, {
      route: "/company/branches",
      path: "/company/branches",
      user: hq,
      get: { "/company/branches": respond },
    });

  it("lists the branches as cards with status, address, login, plan, counts and credits", async () => {
    const closed = { ...visoko, id: 22, business_name: "Zornik Kakanj", status: "deactivated" as const, plan_name: null };
    renderPage(() => ({ branches: [visoko, closed], total: 2 }));

    const card = within(await screen.findByTestId("branch-card-21"));
    expect(card.getByRole("heading", { name: "Zornik Visoko" })).toBeInTheDocument();
    expect(card.getByText(t("company.branchStatus.active"))).toBeInTheDocument();
    expect(card.getByText("Alije Izetbegovića 22, Visoko")).toBeInTheDocument();
    expect(card.getByText("zornik.visoko@test.com")).toBeInTheDocument();
    expect(card.getAllByRole("term").map((term) => term.textContent)).toEqual([
      t("company.overview.columnPlan"),
      t("company.overview.columnOffers"),
      t("company.overview.columnPending"),
      t("company.overview.columnCredits"),
    ]);
    expect(card.getAllByRole("definition").map((value) => value.textContent)).toEqual(["Standard", "4", "1", "6 / 50"]);
    expect(card.getByRole("link", { name: t("company.branches.openBranch", { name: "Zornik Visoko" }) })).toHaveAttribute(
      "href",
      "/company/branches/21",
    );
    const kakanj = within(screen.getByTestId("branch-card-22"));
    expect(kakanj.getByText(t("company.branchStatus.deactivated"))).toBeInTheDocument();
    expect(kakanj.getByText(t("company.credits.noPlan"))).toBeInTheDocument();
    expect(screen.getByTestId("branches-count")).toHaveTextContent(t("company.branches.count", { count: 2 }));
    expect(screen.getByRole("link", { name: t("company.branches.newBranch") })).toHaveAttribute("href", "/company/branches/new");
  });

  it("filters by name in the bar, and by city and status in the drawer, with removable chips", async () => {
    const respond = vi.fn(() => ({ branches: [visoko], total: 1 }));
    renderPage(respond);
    await screen.findByTestId("branch-card-21");

    await userEvent.type(screen.getByRole("searchbox", { name: t("company.branches.search") }), "vis");
    await waitFor(() => expect(respond).toHaveBeenLastCalledWith(expect.objectContaining({ q: "vis" })));

    const filtersButton = screen.getByRole("button", { name: t("listFilters.button") });
    await userEvent.click(filtersButton);
    const drawer = within(screen.getByRole("dialog", { name: t("listFilters.title") }));
    await userEvent.click(drawer.getByRole("button", { name: t("company.branchStatus.deactivated") }));
    await waitFor(() => expect(respond).toHaveBeenLastCalledWith(expect.objectContaining({ status: "deactivated" })));
    await drawer.findByRole("option", { name: "Zenica" });
    await userEvent.selectOptions(drawer.getByLabelText(t("listFilters.city")), "Zenica");
    await waitFor(() => expect(respond).toHaveBeenLastCalledWith(expect.objectContaining({ city_id: "3" })));
    await userEvent.keyboard("{Escape}");

    expect(screen.getAllByTestId("active-filter").map((chip) => chip.textContent)).toEqual(["Zenica", t("company.branchStatus.deactivated")]);
    await userEvent.click(screen.getByRole("button", { name: t("listFilters.remove", { filter: t("company.branches.statusFilter") }) }));
    await waitFor(() => expect(respond).toHaveBeenLastCalledWith(expect.objectContaining({ status: "" })));
    await userEvent.click(screen.getByRole("button", { name: t("listFilters.clear") }));
    await waitFor(() => expect(respond).toHaveBeenLastCalledWith(expect.objectContaining({ q: "", city_id: "" })));
  });

  it("shows an empty card with the create link", async () => {
    renderPage(() => ({ branches: [], total: 0 }));
    expect(await screen.findByTestId("branches-empty")).toHaveTextContent(t("company.branches.emptyTitle"));
    expect(screen.getAllByRole("link", { name: t("company.branches.newBranch") })).toHaveLength(2);
  });
});

describe("CompanyCreateBranchPage", () => {
  const renderPage = () =>
    renderWithProviders(<CompanyCreateBranchPage />, {
      route: "/company/branches/new",
      path: "/company/branches/new",
      user: hq,
      get: { "/company/me": { company } },
    });

  const fill = async () => {
    await userEvent.type(await screen.findByLabelText(t("company.createBranch.name")), "Zornik Breza");
    await screen.findByRole("option", { name: "Tuzla" });
    await userEvent.selectOptions(screen.getByLabelText(t("cities.label")), "Tuzla");
    await userEvent.type(screen.getByLabelText(t("user.address")), "Titova 1");
    await userEvent.type(screen.getByLabelText(t("user.phone")), "032 111");
    await userEvent.type(screen.getByLabelText(t("company.createBranch.email")), "breza@test.com");
  };

  const branchFields = {
    business_name: "Zornik Breza",
    city_id: 2,
    address: "Titova 1",
    phone: "032 111",
    email: "breza@test.com",
  };

  it("requires every field before sending", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: t("company.createBranch.submit") }));
    expect(screen.getByLabelText(t("company.createBranch.name"))).toHaveAccessibleDescription(t("common.fieldRequired"));
    expect(screen.getByLabelText(t("cities.label"))).toHaveAccessibleDescription(t("common.fieldRequired"));
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it("previews the branch with the company's chain label, then creates it with an invitation", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Branch created and invitation sent.", branch: { id: 30 } } });
    renderPage();
    await fill();

    const preview = screen.getByTestId("branch-preview");
    expect(within(preview).getByText("Zornik Breza")).toBeInTheDocument();
    expect(within(preview).getByText("Tuzla")).toBeInTheDocument();
    await waitFor(() =>
      expect(within(preview).getByText(t("store.chainLabel", { company: "Zornik d.o.o." }))).toBeInTheDocument(),
    );
    // "Šta slijedi" is shown once, with the invitation's text.
    expect(screen.getAllByRole("heading", { name: t("company.createBranch.infoTitle") })).toHaveLength(1);
    expect(screen.getByTestId("branch-next-steps")).toHaveTextContent(t("company.createBranch.infoTextInvite"));
    // No branding choice: a new branch shows the company's logo.
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    // The invitation is the default, so there is no password field.
    expect(screen.getByRole("radio", { name: new RegExp(t("company.createBranch.methods.INVITE.title")) })).toBeChecked();
    expect(screen.queryByLabelText(t("company.createBranch.password"))).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: t("company.createBranch.submit") }));
    expect(apiMock.post).toHaveBeenCalledWith("/company/branches", { ...branchFields, method: "INVITE" });
    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/company/branches/30"));
  });

  it("creates the branch with a temporary password when chosen", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Branch created successfully.", branch: { id: 30 } } });
    renderPage();
    await fill();
    await userEvent.click(screen.getByRole("radio", { name: new RegExp(t("company.createBranch.methods.PASSWORD.title")) }));
    await userEvent.click(screen.getByRole("button", { name: t("company.createBranch.submit") }));
    expect(screen.getByLabelText(t("company.createBranch.password"))).toHaveAccessibleDescription(t("common.fieldRequired"));
    expect(apiMock.post).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText(t("company.createBranch.password")), "lozinka123");
    await userEvent.click(screen.getByRole("button", { name: t("company.createBranch.submit") }));
    expect(apiMock.post).toHaveBeenCalledWith("/company/branches", {
      ...branchFields,
      method: "PASSWORD",
      password: "lozinka123",
    });
    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/company/branches/30"));
  });

  it("shows the server's reason and stays on the form", async () => {
    apiMock.post.mockRejectedValue(axiosError(400, "Korisnik s ovim emailom već postoji."));
    const error = vi.spyOn(toast, "error");
    renderPage();
    await fill();
    await userEvent.click(screen.getByRole("button", { name: t("company.createBranch.submit") }));
    await waitFor(() => expect(error).toHaveBeenCalledWith("Korisnik s ovim emailom već postoji."));
  });
});

describe("CompanyBranchDetailsPage", () => {
  const renderPage = (data: BranchDetails = details(), extra: Record<string, unknown> = {}) =>
    renderWithProviders(<CompanyBranchDetailsPage />, {
      route: "/company/branches/21",
      path: "/company/branches/:id",
      user: hq,
      get: {
        "/company/branches/21": data,
        "/company/branches/21/products": () => ({ products: [makeProduct({ id: 5, name: "Mlijeko" })], total: 1 }),
        "/company/branches/21/orders": () => ({
          orders: [makeOrder({ id: 7, items: [makeOrderItem({ product_name: "Hljeb" })], business_name: "Restoran Ukus" })],
          total: 1,
        }),
        ...extra,
      },
    });

  it("shows the data, the read-only notice and the month's numbers", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { level: 1, name: "Zornik Visoko" })).toBeInTheDocument();
    expect(screen.getByText(t("company.branchDetails.readOnly"))).toBeInTheDocument();
    expect(screen.getByText("12,5 kg")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();

    // "Detalji" starts closed; opening it shows the login email.
    const toggle = screen.getByRole("button", { name: new RegExp(t("company.branchDetails.detailsTitle")) });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "branch-details-body");
    expect(screen.getByText("zornik.visoko@test.com")).not.toBeVisible();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("zornik.visoko@test.com")).toBeVisible();
  });

  it("lists products and orders without any actions, with a search and a status filter per tab", async () => {
    const products = vi.fn(() => ({ products: [makeProduct({ id: 5, name: "Mlijeko" })], total: 1 }));
    renderPage(details(), { "/company/branches/21/products": products });

    const card = (await screen.findByRole("heading", { name: "Mlijeko" })).closest("article")!;
    expect(within(card).queryByRole("link")).not.toBeInTheDocument();
    expect(within(card).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: new RegExp(t("company.branchDetails.productsTab")) })).toHaveTextContent("1");

    await userEvent.type(screen.getByRole("searchbox", { name: t("company.branchDetails.searchProducts") }), "mli");
    await waitFor(() => expect(products).toHaveBeenLastCalledWith(expect.objectContaining({ name: "mli" })));
    await userEvent.click(screen.getByRole("button", { name: t("listFilters.button") }));
    const drawer = within(screen.getByRole("dialog", { name: t("listFilters.title") }));
    await userEvent.click(drawer.getByRole("button", { name: t("productStatus.Sold") }));
    await waitFor(() => expect(products).toHaveBeenLastCalledWith(expect.objectContaining({ status: "Sold" })));
    await userEvent.keyboard("{Escape}");
    expect(screen.getAllByTestId("active-filter").map((chip) => chip.textContent)).toEqual([
      `${t("company.branchDetails.statusFilter")}: ${t("productStatus.Sold")}`,
    ]);

    await userEvent.click(screen.getByRole("tab", { name: t("company.branchDetails.ordersTab") }));
    const order = await screen.findByTestId("order-card");
    expect(within(order).getByText(/Hljeb/)).toBeInTheDocument();
    expect(within(order).getByText(/#K7PM/)).toBeInTheDocument();
    // The order page belongs to the branch and the restaurant: no details link or buttons.
    expect(within(order).queryByRole("link")).not.toBeInTheDocument();
    expect(within(order).queryByRole("button")).not.toBeInTheDocument();
  });

  it("edits the name, city, address and phone", async () => {
    apiMock.put.mockResolvedValue({ data: { message: "Branch updated." } });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: t("company.branchDetails.edit") }));
    const dialog = screen.getByRole("dialog");
    const name = within(dialog).getByLabelText(t("company.createBranch.name"));
    await userEvent.clear(name);
    await userEvent.type(name, "Zornik Visoko 2");
    await userEvent.click(within(dialog).getByRole("button", { name: t("company.branchDetails.save") }));
    expect(apiMock.put).toHaveBeenCalledWith("/company/branches/21", {
      business_name: "Zornik Visoko 2",
      city_id: 1,
      address: "Alije Izetbegovića 22",
      phone: "032 400",
    });
  });

  it("sets a new password", async () => {
    apiMock.patch.mockResolvedValue({ data: { message: "Password changed successfully." } });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: t("company.branchDetails.setPassword") }));
    const dialog = screen.getByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(t("admin.userDetails.newPassword")), "novalozinka1");
    await userEvent.type(within(dialog).getByLabelText(t("admin.userDetails.confirmPassword")), "novalozinka1");
    await userEvent.click(within(dialog).getByRole("button", { name: t("admin.userDetails.savePassword") }));
    expect(apiMock.patch).toHaveBeenCalledWith("/company/branches/21/password", { password: "novalozinka1" });
  });

  it("hides the invitation once the branch has logged in", async () => {
    renderPage();
    await screen.findByRole("heading", { level: 1, name: "Zornik Visoko" });
    expect(screen.queryByRole("button", { name: t("company.branchDetails.resendInvitation") })).not.toBeInTheDocument();
    expect(screen.queryByText(t("company.branchDetails.neverLoggedIn"))).not.toBeInTheDocument();
  });

  it("offers the invitation to a branch that never logged in", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Invitation sent." } });
    renderPage(details({ last_login_at: null }));
    expect(await screen.findByText(t("company.branchDetails.neverLoggedIn"))).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: t("company.branchDetails.resendInvitation") }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/zornik\.visoko@test\.com/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: t("company.branchDetails.confirmSend") }));
    expect(apiMock.post).toHaveBeenCalledWith("/company/branches/21/invitation");
  });

  it("does not offer the invitation to a deactivated branch", async () => {
    renderPage(details({ last_login_at: null, status: "deactivated", deactivated_at: "2026-10-05T10:00:00.000Z" }));
    await screen.findByRole("heading", { level: 1, name: "Zornik Visoko" });
    expect(screen.queryByRole("button", { name: t("company.branchDetails.resendInvitation") })).not.toBeInTheDocument();
  });

  it("deactivates after confirming and shows the refusal with accepted pickups", async () => {
    apiMock.post.mockRejectedValueOnce(
      axiosError(400, "Poslovnica još ima prihvaćena preuzimanja (2). Sačekajte da budu preuzeta ili otkazana."),
    );
    const error = vi.spyOn(toast, "error");
    renderPage();
    expect(await screen.findByText(t("company.branchDetails.deactivatePending"))).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("deactivate-branch"));
    const dialog = screen.getByRole("dialog");
    expect(apiMock.post).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: t("company.branchDetails.deactivate") }));
    expect(apiMock.post).toHaveBeenCalledWith("/company/branches/21/deactivate");
    await waitFor(() =>
      expect(error).toHaveBeenCalledWith(
        "Poslovnica još ima prihvaćena preuzimanja (2). Sačekajte da budu preuzeta ili otkazana.",
      ),
    );
    // The dialog stays open after a refusal.
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("opens the same deactivate confirmation from the hero's power button", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Branch deactivated." } });
    renderPage();
    const power = await screen.findByTestId("hero-deactivate");
    expect(power).toHaveAccessibleName(t("company.branchDetails.deactivateBranch"));
    expect(within(power).queryByText(t("company.branchDetails.deactivateBranch"))).not.toBeInTheDocument();
    await userEvent.click(power);
    const dialog = screen.getByRole("dialog", { name: t("company.branchDetails.deactivateConfirmTitle") });
    await userEvent.click(within(dialog).getByRole("button", { name: t("company.branchDetails.deactivate") }));
    expect(apiMock.post).toHaveBeenCalledWith("/company/branches/21/deactivate");
  });

  it("has no power button on a deactivated branch", async () => {
    renderPage(details({ status: "deactivated", deactivated_at: "2026-10-20T08:00:00.000Z", deactivated_by_email: "zornik@test.com" }));
    await screen.findByRole("heading", { level: 1, name: "Zornik Visoko" });
    expect(screen.queryByTestId("hero-deactivate")).not.toBeInTheDocument();
  });

  it("reactivates a deactivated branch", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Branch reactivated." } });
    renderPage(details({ status: "deactivated", deactivated_at: "2026-10-20T08:00:00.000Z", deactivated_by_email: "zornik@test.com" }));
    expect(await screen.findByText(/zornik@test.com/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: t("company.branchDetails.reactivate") }));
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: t("company.branchDetails.reactivate") }),
    );
    expect(apiMock.post).toHaveBeenCalledWith("/company/branches/21/reactivate");
  });

  it("shows a not-found state for another company's branch", async () => {
    renderPage(details(), { "/company/branches/21": axiosError(404, "Poslovnica nije pronađena.") });
    expect(await screen.findByText(t("company.branchDetails.notFoundTitle"))).toBeInTheDocument();
  });
});
