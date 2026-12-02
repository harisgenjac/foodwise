import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MyProductsPage from "./MyProductsPage.js";
import { apiMock, makeProduct, makeUser, renderWithProviders, t } from "../test/utils.js";
import type { Product } from "../types/index.js";

const TOTAL = 30;

type Params = { limit: number; name: string; status: string; category: string };

// The server pages the store's products: `limit` rows out of TOTAL, or none for a name search.
const renderPage = (route = "/my-products", products?: (params: Params) => { products: Product[]; total: number }) =>
  renderWithProviders(<MyProductsPage />, {
    route,
    path: "/my-products",
    user: makeUser({ role: "STORE" }),
    get: {
      "/products/mine":
        products ??
        ((params: Params) => {
          const total = params.name ? 14 : TOTAL;
          const count = Math.min(params.limit, total);
          return {
            products: Array.from({ length: count }, (_, i) => makeProduct({ id: i + 1, name: `Proizvod ${i + 1}` })),
            total,
          };
        }),
    },
  });

const lastParams = () => apiMock.get.mock.calls.filter(([url]) => url === "/products/mine").at(-1)?.[1]?.params;
const loadMoreButton = () => screen.getByRole("button", { name: t("common.loadMore") });
const searchField = () => screen.getByPlaceholderText(t("myProducts.searchPlaceholder"));
const filtersButton = () => screen.getByRole("button", { name: new RegExp(`^${t("listFilters.button")}`) });
const chips = () => screen.queryAllByTestId("active-filter").map((chip) => chip.textContent);
const openMenu = async (name: string) => userEvent.click(screen.getByRole("button", { name: t("myProducts.moreActions", { name }) }));

describe("MyProductsPage", () => {
  it("shows the header with Dodaj proizvod, 12 products and loads 12 more", async () => {
    renderPage();
    await screen.findByText("Proizvod 12");
    expect(screen.getByRole("heading", { level: 1, name: t("myProducts.title") })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t("myProducts.addProductButton") })).toHaveAttribute("href", "/add-product");
    expect(screen.queryByText("Proizvod 13")).not.toBeInTheDocument();
    expect(lastParams()).toMatchObject({ limit: 12 });
    expect(screen.getByText(t("common.showingOf", { shown: 12, total: TOTAL }))).toBeInTheDocument();

    await userEvent.click(loadMoreButton());
    expect(await screen.findByText("Proizvod 24")).toBeInTheDocument();
    expect(lastParams()).toMatchObject({ limit: 24 });
    expect(screen.getByText(t("common.showingOf", { shown: 24, total: TOTAL }))).toBeInTheDocument();
  });

  it("starts on Available products, shown as an active filter", async () => {
    renderPage();
    await screen.findByText("Proizvod 12");
    expect(lastParams()).toMatchObject({ status: "Available", category: "", expiryWithinDays: "" });
    expect(chips()).toEqual([t("myProducts.status.Available")]);
    expect(filtersButton()).toHaveAccessibleName(new RegExp(t("listFilters.activeCount", { count: 1 })));
  });

  it("fills the name filter from ?q= (the header search) and searches by it", async () => {
    renderPage("/my-products?q=sir%20trapist");
    expect(await screen.findByPlaceholderText(t("myProducts.searchPlaceholder"))).toHaveValue("sir trapist");
    await waitFor(() => expect(lastParams()).toMatchObject({ name: "sir trapist", status: "Available" }));
  });

  it("starts on products expiring today with ?expiry=0 (the store home's Expires today card)", async () => {
    renderPage("/my-products?expiry=0");
    await waitFor(() => expect(lastParams()).toMatchObject({ expiryWithinDays: "0", status: "Available" }));
    expect(chips()).toContain(t("myProducts.expiryToday"));
  });

  it("goes back to the first page when a filter changes", async () => {
    renderPage();
    await screen.findByText("Proizvod 12");
    await userEvent.click(loadMoreButton());
    await screen.findByText("Proizvod 24");

    await userEvent.type(searchField(), "Pro");
    await waitFor(() => expect(lastParams()).toMatchObject({ name: "Pro", limit: 12 }));
    await waitFor(() => expect(screen.queryByText("Proizvod 13")).not.toBeInTheDocument());
  });

  describe("filters", () => {
    it("sets the category, status and expiry in the drawer and shows them as chips", async () => {
      renderPage();
      await screen.findByText("Proizvod 12");
      await userEvent.click(filtersButton());
      const drawer = screen.getByRole("dialog", { name: t("listFilters.title") });

      const category = within(drawer).getByRole("group", { name: t("myProducts.filterCategory") });
      await userEvent.click(within(category).getByRole("button", { name: t("categories.Dairy") }));
      await waitFor(() => expect(lastParams()).toMatchObject({ category: "Dairy" }));

      const status = within(drawer).getByRole("group", { name: t("myProducts.filterStatus") });
      await userEvent.click(within(status).getByRole("button", { name: t("myProducts.status.Sold") }));
      await waitFor(() => expect(lastParams()).toMatchObject({ status: "Sold" }));
      expect(within(status).getByRole("button", { name: t("myProducts.status.Sold") })).toHaveAttribute("aria-pressed", "true");

      const expiry = within(drawer).getByRole("group", { name: t("myProducts.filterExpiry") });
      await userEvent.click(within(expiry).getByRole("button", { name: t("myProducts.expiry3Days") }));
      await waitFor(() => expect(lastParams()).toMatchObject({ expiryWithinDays: "3" }));

      await userEvent.click(within(drawer).getByRole("button", { name: t("listFilters.close") }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(chips()).toEqual([t("categories.Dairy"), t("myProducts.status.Sold"), t("myProducts.expiry3Days")]);
      expect(filtersButton()).toHaveFocus();
    });

    it("shows every status with Svi, and a chip's × removes its filter", async () => {
      renderPage();
      await screen.findByText("Proizvod 12");
      await userEvent.click(screen.getByRole("button", { name: t("listFilters.remove", { filter: t("myProducts.filterStatus") }) }));
      await waitFor(() => expect(lastParams()).toMatchObject({ status: "" }));
      expect(chips()).toEqual([]);

      await userEvent.click(filtersButton());
      const status = screen.getByRole("group", { name: t("myProducts.filterStatus") });
      expect(within(status).getByRole("button", { name: t("myProducts.allStatuses") })).toHaveAttribute("aria-pressed", "true");
    });

    it("Očisti removes the search and every filter but keeps the sort", async () => {
      renderPage();
      await screen.findByText("Proizvod 12");
      await userEvent.selectOptions(screen.getByLabelText(t("filters.sortBy")), t("myProducts.sortExpiry"));
      await userEvent.type(searchField(), "Pro");
      await waitFor(() => expect(lastParams()).toMatchObject({ name: "Pro" }));

      await userEvent.click(screen.getByRole("button", { name: t("listFilters.clear") }));
      await waitFor(() => expect(lastParams()).toMatchObject({ name: "", status: "", sort: "expiry" }));
      expect(searchField()).toHaveValue("");
      expect(chips()).toEqual([]);
      expect(screen.getByRole("button", { name: t("listFilters.clear") })).toBeDisabled();
    });
  });

  describe("sort", () => {
    const sortSelect = () => screen.getByLabelText(t("filters.sortBy"));

    it("sorts by newest by default", async () => {
      renderPage();
      await screen.findByText("Proizvod 12");
      expect(sortSelect()).toHaveValue("newest");
      expect(lastParams()).toMatchObject({ sort: "newest" });
    });

    it.each([
      ["myProducts.sortExpiry", "expiry"],
      ["filters.sortPriceAsc", "price_asc"],
      ["filters.sortPriceDesc", "price_desc"],
      ["filters.sortDiscountDesc", "discount_desc"],
      ["filters.sortNewest", "newest"],
    ])("sends the sort for %s", async (label, sort) => {
      renderPage();
      await screen.findByText("Proizvod 12");
      // Start from another sort, so picking "Newest" is a change as well.
      await userEvent.selectOptions(sortSelect(), sort === "newest" ? "expiry" : "newest");
      await userEvent.selectOptions(sortSelect(), t(label));
      await waitFor(() => expect(lastParams()).toMatchObject({ sort }));
    });

    it("goes back to the first page when the sort changes", async () => {
      renderPage();
      await screen.findByText("Proizvod 12");
      await userEvent.click(loadMoreButton());
      await screen.findByText("Proizvod 24");

      await userEvent.selectOptions(sortSelect(), t("myProducts.sortExpiry"));
      await waitFor(() => expect(lastParams()).toMatchObject({ sort: "expiry", limit: 12 }));
    });
  });

  describe("actions menu", () => {
    it("lists Uredi, Prodano u radnji, Prebaci u donacije and Obriši for a product on offer", async () => {
      renderPage();
      await screen.findByText("Proizvod 1");
      await openMenu("Proizvod 1");
      expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
        t("myProducts.editButton"),
        t("soldInShop.button"),
        t("myProducts.donate"),
        t("myProducts.deleteButton"),
      ]);
    });

    it("offers only Uredi and Obriši for a sold product", async () => {
      renderPage("/my-products", () => ({ products: [makeProduct({ id: 1, name: "Sir", status: "Sold", available_quantity: "0" })], total: 1 }));
      await screen.findByText("Sir");
      await openMenu("Sir");
      expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([t("myProducts.editButton"), t("myProducts.deleteButton")]);
    });

    it("keeps one menu open at a time", async () => {
      renderPage();
      await screen.findByText("Proizvod 2");
      await openMenu("Proizvod 1");
      await openMenu("Proizvod 2");
      expect(screen.getAllByRole("menu")).toHaveLength(1);
      expect(screen.getByRole("menu", { name: t("myProducts.actionsMenu", { name: "Proizvod 2" }) })).toBeInTheDocument();
    });

    it("Uredi opens the edit page", async () => {
      renderPage();
      await screen.findByText("Proizvod 1");
      await openMenu("Proizvod 1");
      await userEvent.click(screen.getByRole("menuitem", { name: t("myProducts.editButton") }));
      expect(await screen.findByTestId("location")).toHaveTextContent("/edit-product/1");
    });

    it("Prodano u radnji opens the shop sale dialog", async () => {
      renderPage();
      await screen.findByText("Proizvod 1");
      await openMenu("Proizvod 1");
      await userEvent.click(screen.getByRole("menuitem", { name: t("soldInShop.button") }));
      expect(await screen.findByRole("dialog")).toBeInTheDocument();
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });

    it("Prebaci u donacije opens the donation dialog", async () => {
      renderPage();
      await screen.findByText("Proizvod 1");
      await openMenu("Proizvod 1");
      await userEvent.click(screen.getByRole("menuitem", { name: t("myProducts.donate") }));
      expect(await screen.findByRole("dialog")).toBeInTheDocument();
    });

    it("Obriši asks first, deletes and keeps the loaded pages", async () => {
      apiMock.delete.mockResolvedValue({ data: { message: "Product deleted successfully." } });
      renderPage();
      await screen.findByText("Proizvod 12");
      await userEvent.click(loadMoreButton());
      await screen.findByText("Proizvod 24");

      await openMenu("Proizvod 1");
      await userEvent.click(screen.getByRole("menuitem", { name: t("myProducts.deleteButton") }));
      const dialog = screen.getByRole("dialog");
      expect(dialog).toHaveTextContent(t("myProducts.deleteConfirmationText", { name: "Proizvod 1" }));
      await userEvent.click(within(dialog).getByRole("button", { name: t("myProducts.confirmDeleteButton") }));

      expect(apiMock.delete).toHaveBeenCalledWith("/products/1");
      await waitFor(() => expect(apiMock.get.mock.calls.filter(([url]) => url === "/products/mine")).toHaveLength(3));
      expect(lastParams()).toMatchObject({ limit: 24 });
      expect(screen.getByText("Proizvod 24")).toBeInTheDocument();
    });
  });

  describe("empty states", () => {
    const empty = () => ({ products: [], total: 0 });

    it("invites the store to add its first product", async () => {
      renderPage("/my-products", empty);
      const card = await screen.findByTestId("my-products-empty");
      expect(card).toHaveTextContent(t("myProducts.noProductsTitle"));
      expect(within(card).getByRole("link", { name: t("myProducts.addProductButton") })).toHaveAttribute("href", "/add-product");
    });

    it("offers Očisti filtere when the filters find nothing", async () => {
      renderPage("/my-products?q=xyz", empty);
      const card = await screen.findByTestId("my-products-empty");
      expect(card).toHaveTextContent(t("myProducts.noResultsTitle"));
      await userEvent.click(within(card).getByRole("button", { name: t("filters.clear") }));
      await waitFor(() => expect(lastParams()).toMatchObject({ name: "", status: "" }));
    });
  });
});
