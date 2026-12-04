import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import { AxiosError, AxiosHeaders } from "axios";
import ProductDetailsPage from "./ProductDetailsPage.js";
import { CartProvider } from "../context/CartContext.js";
import { apiMock, makeCart, makeCartLine, makeProduct, makeUser, renderWithProviders, t } from "../test/utils.js";
import { WEEKDAYS, type Schedule } from "../utils/schedule.js";
import type { Cart, Product, User } from "../types/index.js";

const everyDay = (hours: Schedule["mon"]) => Object.fromEntries(WEEKDAYS.map((day) => [day, hours])) as Schedule;

const STORE = makeUser({
  id: 2,
  role: "STORE",
  business_name: "Market Centar",
  email: "market.centar@demo.ba",
  address: "Titova 1",
  city: "Sarajevo",
  distance_km: 2.1,
  phone: "033 111 222",
  opening_schedule: everyDay({ open: "00:00", close: "24:00" }),
  pickup_schedule: everyDay({ open: "15:00", close: "19:00" }),
  delivery_enabled: true,
  preparation_minutes: 30,
  orders_paused: false,
  orders_paused_until: null,
});

// The page's product: 8 kg free at 5 KM (full price 10 KM), in 3 days.
const PRODUCT = makeProduct({ id: 10, name: "Piletina", unit: "kg", available_quantity: "8", days_until_expiry: 3 });

const other = (id: number, name: string) => makeProduct({ id, name, unit: "kom", available_quantity: "5" });

// GET /cart answers the current `cart`; PUT and DELETE answer the next one.
let cart: Cart;

const renderPage = ({
  product = PRODUCT,
  store = STORE,
  offers = [PRODUCT, other(11, "Jogurt"), other(12, "Kefir")],
  total,
}: { product?: Product; store?: User; offers?: Product[]; total?: number } = {}) =>
  renderWithProviders(
    <CartProvider enabled>
      <ProductDetailsPage />
    </CartProvider>,
    {
      route: "/products/10",
      path: "/products/:id",
      user: makeUser({ id: 1, role: "RESTAURANT" }),
      get: {
        "/products/10": { product },
        "/users/stores/2": { store, stats: { active_offers: offers.length, expiring_today: 0, max_discount: 50 } },
        "/products": { products: offers, total: total ?? offers.length },
        "/cart": () => ({ cart }),
      },
    },
  );

const hero = () => screen.getByTestId("product-hero");
const addButton = () => screen.getByTestId("hero-add");

const otherStoreError = () =>
  new AxiosError("Request failed", "409", undefined, undefined, {
    status: 409,
    statusText: "",
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { error: "Your cart has products from another store.", code: "CART_OTHER_STORE", store_name: "Bingo Ilidža" },
  });

beforeEach(() => {
  cart = makeCart([]);
});

describe("ProductDetailsPage for a restaurant", () => {
  describe("hero", () => {
    it("shows the expiry, category, name, store with the distance, description and price", async () => {
      renderPage();
      expect(await screen.findByRole("heading", { level: 1, name: "Piletina" })).toBeInTheDocument();
      expect(screen.getByTestId("hero-expiry")).toHaveTextContent("Ističe za 3 dana");
      expect(hero()).toHaveTextContent(t("categories.Meat"));
      const storeLink = screen.getByTestId("hero-store");
      expect(storeLink).toHaveAttribute("href", "/stores/2");
      expect(storeLink).toHaveTextContent("Market Centar");
      expect(await within(hero()).findByText("· 2,1 km")).toBeInTheDocument();
      expect(hero()).toHaveTextContent("Svježa piletina");
      expect(screen.getByTestId("hero-price")).toHaveTextContent("5,00 KM");
      expect(hero()).toHaveTextContent("10,00 KM");
      expect(screen.getByTestId("hero-discount")).toHaveTextContent("−50%");
      expect(hero()).toHaveTextContent("Najviše 8 kg. Ništa nije rezervisano dok ne pošaljete narudžbu.");
      expect(within(hero()).getByRole("img", { name: "Piletina" })).toBeInTheDocument();
    });

    it("steps by the unit up to the free quantity, with the total in the button", async () => {
      renderPage({ product: { ...PRODUCT, available_quantity: "3" } });
      await screen.findByTestId("hero-add");
      expect(addButton()).toHaveTextContent("Dodaj u korpu · 5,00 KM");
      const decrease = screen.getByRole("button", { name: t("stepper.decrease", { name: "Piletina" }) });
      const increase = screen.getByRole("button", { name: t("stepper.increase", { name: "Piletina" }) });
      expect(decrease).toBeDisabled();
      await userEvent.click(increase);
      await userEvent.click(increase);
      expect(addButton()).toHaveTextContent("Dodaj u korpu · 15,00 KM");
      expect(increase).toBeDisabled();
      await userEvent.click(decrease);
      expect(addButton()).toHaveTextContent("Dodaj u korpu · 10,00 KM");
    });

    it("steps grams by 100 and keeps a typed amount within the free quantity", async () => {
      renderPage({ product: { ...PRODUCT, unit: "g", available_quantity: "450", discounted_price: "0.01" } });
      const field = await screen.findByRole("textbox", { name: t("productPage.quantityField", { name: "Piletina", unit: "g" }) });
      expect(field).toHaveValue("100");
      await userEvent.click(screen.getByRole("button", { name: t("stepper.increase", { name: "Piletina" }) }));
      expect(field).toHaveValue("200");
      await userEvent.clear(field);
      await userEvent.type(field, "900{Enter}");
      expect(field).toHaveValue("450");
      expect(addButton()).toHaveTextContent("4,50 KM");
      await userEvent.clear(field);
      await userEvent.type(field, "abc{Enter}");
      expect(field).toHaveValue("450");
    });

    it("adds the chosen amount to the cart at once and confirms it", async () => {
      const success = vi.spyOn(toast, "success");
      apiMock.put.mockResolvedValue({ data: { cart: makeCart([makeCartLine({ product_id: 10, quantity: "2" })]) } });
      renderPage();
      await screen.findByTestId("hero-add");
      await userEvent.click(screen.getByRole("button", { name: t("stepper.increase", { name: "Piletina" }) }));
      await userEvent.click(addButton());
      expect(apiMock.put).toHaveBeenCalledWith("/cart/items/10", { quantity: 2 });
      expect(success).toHaveBeenCalledWith(t("productPage.cartSaved", { name: "Piletina" }));
      expect(addButton()).toHaveTextContent("Ažuriraj korpu · 10,00 KM");
    });

    it("starts from the cart's amount when the product is in the cart and sets it", async () => {
      cart = makeCart([makeCartLine({ product_id: 10, quantity: "3" })]);
      apiMock.put.mockResolvedValue({ data: { cart: makeCart([makeCartLine({ product_id: 10, quantity: "2" })]) } });
      renderPage();
      await waitFor(() => expect(addButton()).toHaveTextContent("Ažuriraj korpu · 15,00 KM"));
      await userEvent.click(screen.getByRole("button", { name: t("stepper.decrease", { name: "Piletina" }) }));
      await userEvent.click(addButton());
      expect(apiMock.put).toHaveBeenCalledWith("/cart/items/10", { quantity: 2 });
    });

    it("asks to empty the cart when it holds another store's products", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      renderPage();
      await screen.findByTestId("hero-add");
      apiMock.put.mockRejectedValueOnce(otherStoreError());
      await userEvent.click(addButton());
      const dialog = await screen.findByRole("dialog", { name: t("cart.otherStore.title") });
      expect(dialog).toHaveTextContent("Bingo Ilidža");
      apiMock.put.mockResolvedValueOnce({ data: { cart: makeCart([makeCartLine({ product_id: 10, quantity: "1" })]) } });
      await userEvent.click(within(dialog).getByRole("button", { name: t("cart.otherStore.confirm") }));
      expect(apiMock.put).toHaveBeenLastCalledWith("/cart/items/10", { quantity: 1, replace: true });
    });

    it.each([
      ["sold out", { available_quantity: "0" }],
      ["expired", { status: "Expired" as const, days_until_expiry: -1 }],
      ["removed", { status: "Removed" as const }],
    ])("replaces the controls with a note when the product is %s", async (_case, overrides) => {
      renderPage({ product: { ...PRODUCT, ...overrides } });
      const note = await screen.findByTestId("hero-unavailable");
      expect(note).toHaveTextContent(t("productPage.productUnavailable"));
      expect(screen.queryByTestId("hero-add")).not.toBeInTheDocument();
      expect(screen.queryByTestId("hero-stepper")).not.toBeInTheDocument();
      expect(screen.getByTestId("hero-price")).toHaveTextContent("5,00 KM");
      expect(hero().querySelector("[data-unavailable]")).toHaveClass("grayscale");
    });

    it("says until when a paused store takes no orders", async () => {
      const until = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
      renderPage({ store: { ...STORE, orders_paused: true, orders_paused_until: until } });
      const note = await screen.findByTestId("hero-unavailable");
      expect(note).toHaveTextContent(t("productPage.storeUnavailable"));
      expect(note).toHaveTextContent(/Narudžbe pauzirane do/);
      expect(screen.queryByTestId("hero-add")).not.toBeInTheDocument();
    });

    it("says a closed store takes no orders", async () => {
      renderPage({ store: { ...STORE, opening_schedule: everyDay(null) } });
      const note = await screen.findByTestId("hero-unavailable");
      expect(note).toHaveTextContent(t("productPage.storeUnavailable"));
      expect(note).toHaveTextContent(t("storeHours.closed"));
    });
  });

  describe("details toggles", () => {
    it("are closed at first, open one at a time and close on a second click", async () => {
      renderPage();
      const product = await screen.findByRole("button", { name: t("productPage.productDetails") });
      const store = await screen.findByRole("button", { name: t("productPage.aboutStore") });
      expect(product).toHaveAttribute("aria-expanded", "false");
      expect(store).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByTestId("panel-product")).not.toBeInTheDocument();
      expect(screen.queryByTestId("panel-store")).not.toBeInTheDocument();

      await userEvent.click(product);
      expect(product).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByTestId("panel-product")).toHaveAttribute("id", product.getAttribute("aria-controls"));

      await userEvent.click(store);
      expect(product).toHaveAttribute("aria-expanded", "false");
      expect(store).toHaveAttribute("aria-expanded", "true");
      expect(screen.queryByTestId("panel-product")).not.toBeInTheDocument();
      expect(screen.getByTestId("panel-store")).toBeInTheDocument();

      await userEvent.click(store);
      expect(store).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByTestId("panel-store")).not.toBeInTheDocument();
    });

    it("shows the product's details without what the hero already says", async () => {
      renderPage();
      await userEvent.click(await screen.findByRole("button", { name: t("productPage.productDetails") }));
      const panel = screen.getByTestId("panel-product");
      expect(within(panel).getByTestId("fact-available")).toHaveTextContent("8 kg");
      expect(within(panel).getByTestId("fact-available")).toHaveTextContent(t("productPage.orderLess"));
      expect(within(panel).getByTestId("fact-expiry")).toHaveTextContent("01.01.2030.");
      expect(within(panel).getByTestId("fact-expiry")).toHaveTextContent("Ističe za 3 dana");
      expect(within(panel).getByTestId("fact-unit")).toHaveTextContent(t("units.kg"));
      expect(within(panel).getByTestId("fact-added")).toHaveTextContent("01.01.2030.");
      expect(panel).not.toHaveTextContent("Svježa piletina");
      expect(panel).not.toHaveTextContent("5,00 KM");
      expect(panel).not.toHaveTextContent(t("categories.Meat"));
    });

    it("shows the store with its open state, hours, delivery and contact", async () => {
      renderPage();
      await userEvent.click(await screen.findByRole("button", { name: t("productPage.aboutStore") }));
      const panel = screen.getByTestId("panel-store");
      expect(within(panel).getByRole("link", { name: "Market Centar" })).toHaveAttribute("href", "/stores/2");
      expect(within(panel).getByTestId("panel-open-state")).toHaveTextContent("Otvoreno · do 24:00");
      expect(within(panel).getByTestId("store-kind")).toHaveTextContent(t("store.independent"));
      expect(within(panel).getByRole("link", { name: t("productPage.callStore", { name: "Market Centar" }) })).toHaveAttribute(
        "href",
        "tel:033 111 222",
      );
      expect(within(panel).getByTestId("fact-address")).toHaveTextContent("Titova 1, Sarajevo");
      expect(within(panel).getByTestId("fact-address")).toHaveTextContent("2,1 km od vas");
      expect(within(panel).getByTestId("fact-pickup")).toHaveTextContent("Danas 15:00 – 19:00");
      expect(within(panel).getByTestId("fact-delivery")).toHaveTextContent("Nudi dostavu");
      expect(within(panel).getByTestId("fact-delivery")).toHaveTextContent("Priprema oko 30 min");
      const email = within(panel).getByRole("link", { name: "market.centar@demo.ba" });
      expect(email).toHaveAttribute("href", "mailto:market.centar@demo.ba");
      expect(email).toHaveClass("truncate");
      expect(within(panel).getByTestId("panel-store-offers")).toHaveTextContent("Sve ponude prodavnice (3)");
      expect(within(panel).getByTestId("panel-store-offers")).toHaveAttribute("href", "/stores/2");
    });

    it("shows a paused store's pause in the delivery line", async () => {
      renderPage({ store: { ...STORE, orders_paused: true, orders_paused_until: null } });
      await userEvent.click(await screen.findByRole("button", { name: t("productPage.aboutStore") }));
      expect(screen.getByTestId("fact-delivery")).toHaveTextContent(/Narudžbe pauzirane/);
    });
  });

  describe("more from the store", () => {
    it("lists the store's other offers without this product, with Sve (N)", async () => {
      renderPage({ total: 21 });
      const section = await screen.findByTestId("more-from-store");
      expect(within(section).getByRole("heading", { name: "Još iz prodavnice Market Centar" })).toBeInTheDocument();
      const cards = within(section).getAllByTestId("store-product-card");
      expect(cards.map((card) => within(card).getByRole("link").textContent)).toEqual(["Jogurt", "Kefir"]);
      expect(within(section).getByTestId("more-from-store-all")).toHaveAttribute("href", "/stores/2");
      expect(within(section).getByTestId("more-from-store-all")).toHaveTextContent("Sve (21)");
      expect(within(section).queryByTestId("product-slider")).not.toBeInTheDocument();
    });

    it("becomes a slider with more than four other offers", async () => {
      renderPage({ offers: [PRODUCT, ...[11, 12, 13, 14, 15].map((id) => other(id, `Proizvod ${id}`))] });
      const section = await screen.findByTestId("more-from-store");
      expect(within(section).getByTestId("product-slider")).toBeInTheDocument();
      expect(within(section).getAllByTestId("store-product-card")).toHaveLength(5);
    });

    it("is hidden when the store has nothing else", async () => {
      renderPage({ offers: [PRODUCT] });
      await screen.findByTestId("hero-add");
      await waitFor(() => expect(apiMock.get).toHaveBeenCalledWith("/products", expect.anything()));
      expect(screen.queryByTestId("more-from-store")).not.toBeInTheDocument();
    });

    it("adds another product with its + at once", async () => {
      apiMock.put.mockResolvedValue({ data: { cart: makeCart([makeCartLine({ product_id: 11, quantity: "1" })]) } });
      renderPage();
      await screen.findByTestId("more-from-store");
      await userEvent.click(screen.getByRole("button", { name: t("stepper.add", { name: "Jogurt" }) }));
      expect(apiMock.put).toHaveBeenCalledWith("/cart/items/11", { quantity: 1 });
    });
  });

  describe("cart bar", () => {
    it("shows the cart while it is not empty", async () => {
      cart = makeCart([makeCartLine({ product_id: 10, quantity: "2" })]);
      renderPage();
      const bar = await screen.findByTestId("store-cart-bar");
      expect(within(bar).getByTestId("store-cart-bar-store")).toHaveTextContent("Korpa · Prodavnica Merkator");
      expect(within(bar).getByRole("link", { name: t("storePage.cartBar.goToCart") })).toHaveAttribute("href", "/cart");
    });

    it("is hidden with an empty cart", async () => {
      renderPage();
      await screen.findByTestId("hero-add");
      expect(screen.queryByTestId("store-cart-bar")).not.toBeInTheDocument();
    });
  });
});

describe("ProductDetailsPage for the owning store", () => {
  it("keeps the store's page and actions", async () => {
    renderWithProviders(<ProductDetailsPage />, {
      route: "/products/10",
      path: "/products/:id",
      user: makeUser({ id: 2, role: "STORE" }),
      get: {
        "/products/10": { product: { ...PRODUCT, sold_in_shop: "0", pending_quantity: "0", shop_shortage: "0" } },
        "/products/10/shop-sales": { sales: [], total: "0" },
      },
    });
    expect(await screen.findByRole("heading", { level: 1, name: "Piletina" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t("myProducts.editButton") })).toHaveAttribute("href", "/edit-product/10");
    expect(screen.getByRole("button", { name: t("donations.fromProduct.button") })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("soldInShop.button") })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("myProducts.deleteButton") })).toBeInTheDocument();
    expect(screen.queryByTestId("product-hero")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("productPage.productDetails") })).not.toBeInTheDocument();
  });
});
