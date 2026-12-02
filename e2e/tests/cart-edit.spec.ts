import { expect, test, type Page } from "@playwright/test";
import { runId, storageState } from "../support/accounts.js";
import { apiAs, createProduct } from "../support/api.js";
import { addToCart, cartQuantity, emptyCart, open, reload } from "../support/ui.js";

// Editing the cart before sending (docs/product.md): a line's quantity with its stepper, removing a
// line and emptying the cart; the totals in the summary and the send bar follow. The seeded
// restaurant is shared by the specs, so the test starts and ends with an empty cart; it sends nothing.

const cartLine = (page: Page, name: string) => page.getByTestId("cart-line").filter({ hasText: name });

test.describe("editing the cart", () => {
  let restaurant: Page;

  test.beforeEach(async ({ browser }) => {
    const context = await browser.newContext({ storageState: storageState("restaurant") });
    restaurant = await context.newPage();
    await emptyCart(restaurant);
  });

  test.afterEach(async () => {
    await emptyCart(restaurant);
    await restaurant.context().close();
  });

  test("changes a quantity, removes a line and empties the cart", async () => {
    const id = runId();
    const cheese = `E2E Kajmak ${id}`;
    const yogurt = `E2E Jogurt ${id}`;
    const storeApi = await apiAs("store");
    // 2 KM per kg (4 KM full price) and 1 KM per kg (4 KM full price).
    await createProduct(storeApi, { name: cheese, quantity: 10 });
    await createProduct(storeApi, { name: yogurt, quantity: 10, discounted_price: 1 });
    await storeApi.dispose();

    const total = restaurant.getByTestId("cart-send-total");
    const summary = restaurant.getByTestId("cart-summary");

    await test.step("Restoran puni korpu", async () => {
      await addToCart(restaurant, cheese, "2");
      await addToCart(restaurant, yogurt, "3");
      await expect(restaurant.getByRole("link", { name: "Korpa, 2 proizvoda" })).toBeVisible();
      await open(restaurant, "/cart");
      await expect(restaurant.getByTestId("cart-line")).toHaveCount(2);
      await expect(total).toHaveText("7,00 KM");
      await expect(summary).toContainText("2 proizvoda");
      await expect(restaurant.getByTestId("cart-summary-total")).toHaveText("7,00 KM");
    });

    await test.step("Mijenja količinu stepperom i upisom", async () => {
      await cartLine(restaurant, cheese).getByRole("button", { name: `Povećaj količinu: ${cheese}` }).click();
      await expect(cartQuantity(restaurant, cheese)).toHaveValue("3");
      const quantity = cartQuantity(restaurant, cheese);
      await quantity.fill("5");
      await quantity.press("Enter");
      await expect(cartLine(restaurant, cheese).getByTestId("cart-line-total")).toHaveText("10,00 KM");
      await expect(total).toHaveText("13,00 KM");
      // Still 5 after a reload: the cart is kept on the server.
      await reload(restaurant);
      await expect(cartQuantity(restaurant, cheese)).toHaveValue("5");
    });

    await test.step("Uklanja liniju", async () => {
      await restaurant.getByRole("button", { name: `Ukloni ${yogurt} iz korpe` }).click();
      await expect(cartLine(restaurant, yogurt)).toHaveCount(0);
      await expect(restaurant.getByRole("link", { name: "Korpa, 1 proizvod" })).toBeVisible();
      await expect(total).toHaveText("10,00 KM");
    });

    await test.step("Prazni korpu", async () => {
      await restaurant.getByRole("button", { name: "Isprazni korpu" }).click();
      const confirm = restaurant.getByRole("dialog", { name: "Isprazniti korpu?" });
      await expect(confirm.getByText("Svi proizvodi će biti uklonjeni iz korpe.")).toBeVisible();
      await confirm.getByRole("button", { name: "Isprazni korpu" }).click();
      await expect(restaurant.getByRole("heading", { name: "Korpa je prazna" })).toBeVisible();
      await expect(restaurant.getByRole("link", { name: "Korpa", exact: true })).toBeVisible();
    });
  });
});
