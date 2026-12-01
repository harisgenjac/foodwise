import { expect, test, type Page } from "@playwright/test";
import { ACCOUNTS, runId, storageState } from "../support/accounts.js";
import { apiAs, createProduct } from "../support/api.js";
import { emptyCart, open, searchMarketplace, settleOverlays, toast } from "../support/ui.js";

// The restaurant's product page (docs/product.md): the hero adds the chosen amount to the cart at
// once, the details open on demand, the store's other offers add with their own +, and the cart
// bar leads to the cart. The seeded restaurant's cart is shared by the specs, so each test starts
// and ends with an empty cart.

test.describe("product page", () => {
  let restaurant: Page;
  let name: string;
  let productId: number;
  // Another offer of the same store, for the row under the product.
  let otherName: string;

  test.beforeEach(async ({ browser }) => {
    const id = runId();
    name = `E2E Šampinjoni ${id}`;
    otherName = `E2E Kajmak ${id}`;
    const storeApi = await apiAs("store");
    productId = (await createProduct(storeApi, { name, quantity: 18, unit: "pak", original_price: 3.5, discounted_price: 1.9 })).id;
    await createProduct(storeApi, { name: otherName, unit: "kom" });
    await storeApi.dispose();
    const context = await browser.newContext({ storageState: storageState("restaurant") });
    restaurant = await context.newPage();
    await emptyCart(restaurant);
  });

  test.afterEach(async () => {
    await emptyCart(restaurant);
    await restaurant.context().close();
  });

  test("a restaurant opens a product from Search, adds an amount, reads the details and adds from the store's row", async () => {
    const card = await searchMarketplace(restaurant, name);
    await card.getByRole("link", { name }).click();
    await expect(restaurant).toHaveURL(new RegExp(`/products/${productId}$`));

    const hero = restaurant.getByTestId("product-hero");
    await expect(hero.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(hero.getByRole("link", { name: ACCOUNTS.store.businessName })).toHaveAttribute("href", /\/stores\/\d+$/);
    await expect(hero).toContainText("Najviše 18 pak. Ništa nije rezervisano dok ne pošaljete narudžbu.");

    // 1 pak to start; two steps up make 3, and the button follows the total.
    const add = hero.getByTestId("hero-add");
    await expect(add).toHaveText("Dodaj u korpu · 1,90 KM");
    const increase = hero.getByRole("button", { name: `Povećaj količinu: ${name}` });
    await increase.click();
    await increase.click();
    await expect(hero.getByRole("textbox", { name: `Količina za korpu: ${name} (pak)` })).toHaveValue("3");
    await expect(add).toHaveText("Dodaj u korpu · 5,70 KM");
    await add.click();
    await expect(toast(restaurant, `${name} je u korpi.`)).toBeVisible();
    await expect(add).toHaveText("Ažuriraj korpu · 5,70 KM");

    const bar = restaurant.getByTestId("store-cart-bar");
    await expect(bar.getByTestId("store-cart-bar-store")).toHaveText(`Korpa · ${ACCOUNTS.store.businessName}`);

    // The details open one at a time.
    const details = restaurant.getByRole("button", { name: "Detalji proizvoda" });
    const about = restaurant.getByRole("button", { name: "O prodavnici" });
    await expect(details).toHaveAttribute("aria-expanded", "false");
    await details.click();
    await expect(restaurant.getByTestId("fact-available")).toContainText("18 pak");
    await about.click();
    await expect(details).toHaveAttribute("aria-expanded", "false");
    await expect(restaurant.getByTestId("panel-product")).toBeHidden();
    const storePanel = restaurant.getByTestId("panel-store");
    await expect(storePanel.getByRole("link", { name: ACCOUNTS.store.businessName, exact: true })).toBeVisible();
    await expect(storePanel.getByTestId("panel-store-offers")).toHaveAttribute("href", /\/stores\/\d+$/);

    // Another offer of the store goes in with its +.
    const row = restaurant.getByTestId("more-from-store");
    await expect(row.getByRole("heading", { name: `Još iz prodavnice ${ACCOUNTS.store.businessName}` })).toBeVisible();
    await expect(row.getByTestId("store-product-card").filter({ hasText: name })).toHaveCount(0);
    const otherCard = row.getByTestId("store-product-card").filter({ hasText: otherName });
    await otherCard.getByRole("button", { name: `Dodaj u korpu: ${otherName}` }).click();
    await expect(otherCard.getByRole("group", { name: `Količina u korpi: ${otherName}` })).toBeVisible();
    await expect(bar).toContainText("2 proizvoda");

    await settleOverlays(restaurant);
    await bar.getByRole("link", { name: "Idi na korpu" }).click();
    await expect(restaurant).toHaveURL(/\/cart$/);
    const line = restaurant.getByTestId("cart-line").filter({ hasText: name });
    await expect(line.getByLabel(`Količina: ${name}`)).toHaveValue("3");
    await expect(restaurant.getByTestId("cart-line").filter({ hasText: otherName })).toBeVisible();
  });

  test("fits a 375 px phone without a horizontal scroll", async () => {
    await restaurant.setViewportSize({ width: 375, height: 812 });
    await open(restaurant, `/products/${productId}`);
    await expect(restaurant.getByTestId("hero-add")).toBeVisible();
    await restaurant.getByRole("button", { name: "O prodavnici" }).click();
    await expect(restaurant.getByTestId("panel-store")).toBeVisible();
    await expect(restaurant.getByTestId("more-from-store")).toBeVisible();
    const { scrollWidth, innerWidth } = await restaurant.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });
});
