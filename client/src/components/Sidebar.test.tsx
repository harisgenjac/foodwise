import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Sidebar from "./Sidebar.js";
import i18n from "../i18n/config.js";
import { apiMock, makeUser, renderWithProviders, t } from "../test/utils.js";

const renderSidebar = (
  user: ReturnType<typeof makeUser>,
  { branchRequests = 0, pendingOrders = 0, open = true, locked = false, route = "/dashboard" } = {},
) =>
  renderWithProviders(<Sidebar isSidebarOpen={open} locked={locked} />, {
    route,
    path: route,
    user,
    get: {
      "/admin/credits/requests/pending-count": { count: 0 },
      "/company/credits/branch-requests/count": { count: branchRequests },
      "/orders/store": { orders: [], total: pendingOrders },
    },
  });

// The role's list of links (the account block below it is not part of the list).
const links = () =>
  within(screen.getByRole("navigation"))
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));
const account = () => screen.getByTestId("sidebar-account");

afterEach(async () => {
  await i18n.changeLanguage("bs");
});

describe("Sidebar", () => {
  it("shows a store one flat list: home, products, orders, packing, handover, credits, reports, donate, sponsor", async () => {
    renderSidebar(makeUser({ role: "STORE", business_name: "Market" }));
    expect(await screen.findByRole("link", { name: "Moji proizvodi" })).toBeInTheDocument();
    expect(links()).toEqual([
      "/dashboard",
      "/my-products",
      "/orders",
      "/packing",
      "/pickups",
      "/credits",
      "/reports",
      "/donate-food",
      "/sponsor",
    ]);
    // "Preuzimanja" is now "Predaja"; the page and its route stay.
    expect(screen.getByRole("link", { name: "Predaja" })).toHaveAttribute("href", "/pickups");
    expect(screen.getByRole("link", { name: "Doniraj hranu" })).toHaveAttribute("href", "/donate-food");
    // No section titles, no Dodaj proizvod, no My profile link in the list.
    expect(screen.queryByText("Humanitarno")).not.toBeInTheDocument();
    expect(links()).not.toContain("/add-product");
    expect(links()).not.toContain("/my-profile");
  });

  it("shows a restaurant one flat list: home, search, stores, my orders, reports, donate food, sponsor", async () => {
    renderSidebar(makeUser({ role: "RESTAURANT", business_name: "Ukus" }));
    expect(await screen.findByRole("link", { name: t("sidebar.search") })).toBeInTheDocument();
    expect(links()).toEqual(["/dashboard", "/search", "/stores", "/my-orders", "/reports", "/donate-food", "/sponsor"]);
    expect(screen.getByRole("link", { name: t("sidebar.donateFood") })).toHaveAttribute("href", "/donate-food");
    // The cart is in the header only; restaurants have no Pickups or credits page.
    expect(links()).not.toContain("/cart");
    expect(links()).not.toContain("/pickups");
    expect(links()).not.toContain("/credits");
    expect(apiMock.get).not.toHaveBeenCalledWith("/orders/store", expect.anything());
  });

  it("keeps a company headquarters' links, without My profile in the list", async () => {
    renderSidebar(makeUser({ role: "COMPANY", company_id: 3, phone: "035 000 111" }));
    expect(await screen.findByRole("link", { name: t("sidebar.companyOverview") })).toHaveAttribute("href", "/dashboard");
    expect(links()).toEqual(["/dashboard", "/company/branches", "/company/credits", "/company/reports", "/company/profile"]);
  });

  it("shows the headquarters how many branch top-ups wait for it", async () => {
    renderSidebar(makeUser({ role: "COMPANY", company_id: 3, phone: "035 000 111" }), { branchRequests: 2 });
    // The count is part of the link's name; the badge itself is hidden from screen readers.
    const credits = await screen.findByRole("link", { name: "Krediti i pretplate, 2 na čekanju" });
    expect(credits).toHaveAttribute("href", "/company/credits");
    expect(await within(credits).findByText("2")).toHaveAttribute("aria-hidden", "true");
  });

  it("keeps the admin's links, without My profile in the list", async () => {
    renderSidebar(makeUser({ role: "ADMIN" }));
    expect(await screen.findByRole("link", { name: t("sidebar.adminCompanies") })).toHaveAttribute("href", "/admin/companies");
    expect(links().at(-1)).toBe("/admin/actions");
    expect(links()).not.toContain("/my-profile");
  });

  it("uses 48 px rows with 16 px text and 22 px icons, bold for the current page, and pins the account block", async () => {
    renderSidebar(makeUser({ role: "ADMIN" }), { route: "/admin" });
    const current = await screen.findByRole("link", { name: t("sidebar.adminDashboard") });
    expect(current).toHaveClass("h-12", "text-base", "gap-3.5", "rounded-[10px]", "px-3", "font-bold", "bg-brand-50", "text-brand-800");
    const other = screen.getByRole("link", { name: t("sidebar.adminUsers") });
    expect(other).toHaveClass("h-12", "font-medium");
    expect(other.querySelector("svg")).toHaveClass("h-[22px]", "w-[22px]");
    // The longest list scrolls under the account block, which stays at the bottom.
    expect(account()).toHaveClass("sticky", "bottom-0", "bg-white");
    expect(within(account()).getByRole("link", { name: "Moj profil" })).toHaveClass("h-12");
  });

  it("shows a store how many orders wait for its answer, in orange, and nothing without any", async () => {
    renderSidebar(makeUser({ role: "STORE" }), { pendingOrders: 3 });
    // The count is part of the link's name; the badge itself is hidden from screen readers.
    const orders = await screen.findByRole("link", { name: "Narudžbe, 3 na čekanju" });
    const badge = await within(orders).findByTestId("sidebar-badge");
    expect(badge).toHaveTextContent("3");
    expect(badge).toHaveClass("bg-accent-700");
    expect(badge).toHaveAttribute("aria-hidden", "true");
    expect(apiMock.get).toHaveBeenCalledWith("/orders/store", { params: { status: "Pending", limit: 1 } });
  });

  it("shows no orders badge to a store with no pending orders", async () => {
    renderSidebar(makeUser({ role: "STORE" }));
    await waitFor(() => expect(apiMock.get).toHaveBeenCalledWith("/orders/store", expect.anything()));
    expect(screen.queryByTestId("sidebar-badge")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Narudžbe" })).toHaveAttribute("href", "/orders");
  });

  it("ends with the My profile button and the language button, for every role", async () => {
    for (const user of [
      makeUser({ role: "STORE", business_name: "Market" }),
      makeUser({ role: "RESTAURANT", business_name: "Ukus" }),
      makeUser({ role: "ADMIN" }),
      makeUser({ role: "COMPANY", company_id: 3, phone: "035 000 111" }),
    ]) {
      const { unmount } = renderSidebar(user);
      const profile = await within(account()).findByRole("link", { name: "Moj profil" });
      expect(profile).toHaveAttribute("href", "/my-profile");
      expect(profile).toHaveAttribute("title", "Moj profil");
      // Only the icon: no name, role or avatar.
      expect(within(account()).queryByText("Amir Hodžić")).not.toBeInTheDocument();
      const language = within(account()).getByRole("button", { name: "Jezik: Bosanski, BS. Promijeni jezik" });
      expect(language).toHaveAttribute("title", "Jezik");
      expect(language).toHaveTextContent("BS");
      unmount();
    }
  });

  it("marks My profile as the current page on /my-profile", async () => {
    renderSidebar(makeUser({ role: "STORE", business_name: "Market" }), { route: "/my-profile" });
    const profile = await within(account()).findByRole("link", { name: "Moj profil" });
    expect(profile).toHaveAttribute("aria-current", "page");
    expect(profile).toHaveClass("bg-brand-50", "border-brand-300", "text-brand-800");
  });

  it("switches the interface language from the language menu, which opens above the button and closes on Escape", async () => {
    renderSidebar(makeUser({ role: "RESTAURANT", business_name: "Ukus" }));
    const button = await within(account()).findByRole("button", { name: "Jezik: Bosanski, BS. Promijeni jezik" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveClass("bg-brand-50");
    const menu = within(account()).getByTestId("language-menu");
    expect(menu).toHaveClass("bottom-full", "right-0");
    expect(within(menu).getByRole("button", { name: "Bosanski" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.keyboard("{Escape}");
    expect(within(account()).queryByTestId("language-menu")).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    await userEvent.click(button);
    await userEvent.click(within(account()).getByRole("button", { name: "English" }));
    expect(i18n.language).toBe("en");
    expect(within(account()).queryByTestId("language-menu")).not.toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Search" })).toBeInTheDocument();
    expect(within(account()).getByRole("button", { name: "Language: English, EN. Change language" })).toHaveTextContent("EN");
  });

  it("collapsed: two 44 px squares, icon and flag only, and the menu opens to the right", async () => {
    renderSidebar(makeUser({ role: "STORE", business_name: "Market" }), { open: false });
    const profile = await within(account()).findByRole("link", { name: "Moj profil" });
    expect(profile).toHaveClass("h-11", "w-11");
    const language = within(account()).getByRole("button", { name: "Jezik: Bosanski, BS. Promijeni jezik" });
    expect(language).toHaveClass("h-11", "w-11");
    expect(language).not.toHaveTextContent("BS");
    await userEvent.click(language);
    expect(within(account()).getByTestId("language-menu")).toHaveClass("fixed");
    await userEvent.click(within(account()).getByRole("button", { name: "English" }));
    expect(i18n.language).toBe("en");
  });

  it("marks Moji proizvodi (store) and Prodavnice (restaurant) as the current page on a product's details", async () => {
    renderSidebar(makeUser({ role: "STORE", business_name: "Market" }), { route: "/products/5" });
    expect(await screen.findByRole("link", { name: "Moji proizvodi" })).toHaveAttribute("aria-current", "page");
  });

  it("marks Prodavnice on a product's details for a restaurant", async () => {
    renderSidebar(makeUser({ role: "RESTAURANT", business_name: "Ukus" }), { route: "/products/5" });
    expect(await screen.findByRole("link", { name: t("sidebar.stores") })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: t("sidebar.search") })).not.toHaveAttribute("aria-current");
  });

  it("collapsed: each link has its name as a tooltip on hover and keyboard focus, and the green focus ring", async () => {
    renderSidebar(makeUser({ role: "STORE", business_name: "Market" }), { open: false });
    const products = await screen.findByRole("link", { name: "Moji proizvodi" });
    expect(products).toHaveClass("focus-visible:outline-brand-300");
    await userEvent.hover(products);
    expect(screen.getByTestId("sidebar-tooltip")).toHaveTextContent("Moji proizvodi");
    await userEvent.unhover(products);
    expect(screen.queryByTestId("sidebar-tooltip")).not.toBeInTheDocument();
    products.focus();
    expect(await screen.findByTestId("sidebar-tooltip")).toHaveTextContent("Moji proizvodi");
  });

  it("while locked: the links are dimmed and inert, My profile and the language still work", async () => {
    renderSidebar(makeUser({ role: "STORE", business_name: "Market" }), { locked: true });
    const profile = await within(account()).findByRole("link", { name: "Moj profil" });
    const nav = screen.getByRole("navigation", { hidden: true });
    expect(nav).toHaveAttribute("inert");
    expect(nav).toHaveAttribute("aria-disabled", "true");
    expect(account().closest("[inert]")).toBeNull();
    expect(profile).toHaveAttribute("href", "/my-profile");
    await userEvent.click(within(account()).getByRole("button", { name: "Jezik: Bosanski, BS. Promijeni jezik" }));
    await userEvent.click(within(account()).getByRole("button", { name: "English" }));
    expect(i18n.language).toBe("en");
    // The order count is not loaded for a locked account.
    expect(apiMock.get).not.toHaveBeenCalledWith("/orders/store", expect.anything());
  });
});
