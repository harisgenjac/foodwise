import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProductDetailsPage from "./ProductDetailsPage.js";
import { apiMock, makeProduct, makeUser, renderWithProviders, t } from "../test/utils.js";
import type { Product } from "../types/index.js";

const OWNER = makeUser({ id: 2, role: "STORE" });
const OTHER_STORE = makeUser({ id: 3, role: "STORE" });

// 12 kom at 6,20 KM (full 11,40 KM): 5 free, 3 sold in the shop, so 4 in orders.
const KAJMAK = makeProduct({
  id: 10,
  name: "Kajmak",
  description: "Domaći kravlji kajmak",
  category: "Dairy",
  image_url: null,
  unit: "kom",
  quantity: "12",
  available_quantity: "5",
  sold_in_shop: "3",
  original_price: "11.40",
  discounted_price: "6.20",
  expiry_date: "2030-01-06",
  created_at: "2030-01-02T08:00:00.000Z",
  days_until_expiry: 4,
});

const renderPage = (product: Product = KAJMAK, user = OWNER) =>
  renderWithProviders(<ProductDetailsPage />, {
    route: "/products/10",
    path: "/products/:id",
    user,
    get: {
      "/products/10": { product },
      "/products/10/shop-sales": { sales: [] },
    },
  });

const hero = async () => within(await screen.findByTestId("store-product-hero"));

describe("Store product details hero", () => {
  it("shows the pills, the price, the four tiles and the owner's actions", async () => {
    renderPage();
    const h = await hero();
    expect(h.getByRole("heading", { level: 1, name: "Kajmak" })).toBeInTheDocument();
    expect(h.getByTestId("product-status")).toHaveTextContent(t("myProducts.status.Available"));
    expect(h.getByTestId("hero-expiry")).toHaveTextContent(t("productPage.expiresInDays", { count: 4 }));
    expect(h.getByTestId("hero-expiry")).toHaveClass("bg-lime");
    expect(h.getByText(t("categories.Dairy"))).toBeInTheDocument();
    expect(h.getByTestId("hero-price")).toHaveTextContent("6,20 KM");
    expect(h.getByText("11,40 KM")).toBeInTheDocument();
    expect(h.getByTestId("hero-discount")).toHaveTextContent("−46%");
    expect(h.getByText("5 kom")).toBeInTheDocument();
    expect(h.getByText("12 kom")).toBeInTheDocument();
    expect(h.getByTestId("hero-expiry-date")).toHaveTextContent("06.01.2030.");
    expect(h.getByTestId("hero-expiry-date")).not.toHaveClass("text-danger-300");
    expect(h.getByText("02.01.2030.")).toBeInTheDocument();
    expect(h.getByRole("link", { name: t("myProducts.editButton") })).toHaveAttribute("href", "/edit-product/10");
    expect(h.getByRole("button", { name: t("donations.fromProduct.button") })).toBeInTheDocument();
    expect(h.getByRole("button", { name: t("soldInShop.button") })).toBeInTheDocument();
    expect(h.getByRole("button", { name: t("myProducts.deleteButton") })).toBeInTheDocument();
    // No image of its own: the category's icon instead.
    expect(h.getByTestId("hero-category-icon")).toBeInTheDocument();
  });

  it("turns the expiry coral and the date red from two days left", async () => {
    renderPage({ ...KAJMAK, days_until_expiry: 2 });
    const h = await hero();
    expect(h.getByTestId("hero-expiry")).toHaveClass("bg-[#F2715C]");
    expect(h.getByTestId("hero-expiry-date")).toHaveClass("text-danger-300");
  });

  it("keeps only Edit for a sold out product, without the expiry pill", async () => {
    renderPage({ ...KAJMAK, status: "Sold", available_quantity: "0" });
    const h = await hero();
    expect(h.getByTestId("product-status")).toHaveTextContent(t("myProducts.status.Sold"));
    expect(h.queryByTestId("hero-expiry")).not.toBeInTheDocument();
    expect(h.getByRole("link", { name: t("myProducts.editButton") })).toBeInTheDocument();
    expect(h.queryAllByRole("button")).toHaveLength(0);
  });

  it("shows another store's product without actions", async () => {
    renderPage(KAJMAK, OTHER_STORE);
    const h = await hero();
    expect(h.queryByRole("link", { name: t("myProducts.editButton") })).not.toBeInTheDocument();
    expect(h.queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByRole("heading", { name: t("myProducts.store") })).toBeInTheDocument();
  });
});

describe("Stock card", () => {
  it("splits the stock into available, ordered and sold in the shop, with a text alternative", async () => {
    renderPage();
    const card = within(await screen.findByTestId("stock-card"));
    expect(within(card.getByTestId("stock-available")).getByText("5 kom")).toBeInTheDocument();
    expect(within(card.getByTestId("stock-ordered")).getByText("4 kom")).toBeInTheDocument();
    expect(within(card.getByTestId("stock-soldInShop")).getByText("3 kom")).toBeInTheDocument();
    const bar = card.getByRole("img");
    expect(bar).toHaveAccessibleName(
      t("myProducts.stock.barLabel", {
        parts: [
          `${t("myProducts.stock.available")} 5 kom`,
          `${t("myProducts.stock.ordered")} 4 kom`,
          `${t("myProducts.stock.soldInShop")} 3 kom`,
        ].join(", "),
        total: "12 kom",
      }),
    );
    expect(bar.querySelectorAll("[data-segment]")).toHaveLength(3);
    expect(card.getByRole("link", { name: t("myProducts.stock.viewOrders") })).toHaveAttribute("href", "/orders");
  });

  it("says there are no orders when nothing is ordered, and draws only the non-empty parts", async () => {
    renderPage({ ...KAJMAK, quantity: "8", available_quantity: "8", sold_in_shop: "0" });
    const card = within(await screen.findByTestId("stock-card"));
    expect(card.getByText(t("myProducts.stock.noOrders"))).toBeInTheDocument();
    expect(card.queryByRole("link")).not.toBeInTheDocument();
    expect(card.getByRole("img").querySelectorAll("[data-segment]")).toHaveLength(1);
  });

  it("leaves the shop's part out for another store", async () => {
    renderPage(KAJMAK, OTHER_STORE);
    const card = within(await screen.findByTestId("stock-card"));
    expect(card.queryByTestId("stock-soldInShop")).not.toBeInTheDocument();
    // For anyone but the owner, what the shop sold counts as ordered.
    expect(within(card.getByTestId("stock-ordered")).getByText("7 kom")).toBeInTheDocument();
    expect(card.queryByText(t("myProducts.stock.noOrders"))).not.toBeInTheDocument();
  });

  it("warns about what the till sold of pending orders", async () => {
    renderPage({ ...KAJMAK, shop_shortage: "2" });
    const card = within(await screen.findByTestId("stock-card"));
    expect(card.getByText(t("myProducts.stock.shortage", { amount: "2 kom" }))).toBeInTheDocument();
  });
});

describe("Delete confirmation", () => {
  it("asks with the product's name and deletes on confirm", async () => {
    apiMock.delete.mockResolvedValue({ data: { message: "Product deleted." } });
    renderPage();
    const h = await hero();
    await userEvent.click(h.getByRole("button", { name: t("myProducts.deleteButton") }));
    const dialog = screen.getByRole("dialog", { name: t("myProducts.deleteDialog.title", { name: "Kajmak" }) });
    expect(within(dialog).getByText(t("myProducts.deleteDialog.text"))).toBeInTheDocument();
    // A danger dialog starts on Cancel.
    expect(within(dialog).getByRole("button", { name: t("common.cancel") })).toHaveFocus();
    await userEvent.click(within(dialog).getByRole("button", { name: t("myProducts.deleteDialog.confirm") }));
    await waitFor(() => expect(apiMock.delete).toHaveBeenCalledWith("/products/10"));
  });

  it("closes on Escape without deleting", async () => {
    renderPage();
    const h = await hero();
    await userEvent.click(h.getByRole("button", { name: t("myProducts.deleteButton") }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(apiMock.delete).not.toHaveBeenCalled();
  });
});
