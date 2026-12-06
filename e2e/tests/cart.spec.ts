import { expect, test, type Page } from "@playwright/test";
import { ACCOUNTS, runId, storageState } from "../support/accounts.js";
import { apiAs, cancelOrder, createProduct, recordShopSale, setProductPrice } from "../support/api.js";
import { PICKUP_SLOT_MINUTES, skipUnlessMinutesLeft } from "../support/timeGuard.js";
import { addToCart, checkout, emptyCart, open, pickupSlots, searchMarketplace, sentOrderId, settleOverlays, toast } from "../support/ui.js";

// The restaurant's cart (docs/product.md): one store per cart, how the cart follows the store's
// changes (a new price and a lower available quantity are taken with a toast, a sold-out product
// must be removed), and what sending does with partial fulfilment on and off. The seeded restaurant
// is shared by the specs, so each test starts and ends with an empty cart and cancels the orders it
// sent (they would count towards the pending-order limit).

const cartLine = (page: Page, name: string) => page.getByTestId("cart-line").filter({ hasText: name });

test.describe("cart", () => {
  let restaurant: Page;
  const sentOrders: number[] = [];

  test.beforeEach(async ({ browser }) => {
    const context = await browser.newContext({ storageState: storageState("restaurant") });
    restaurant = await context.newPage();
    await emptyCart(restaurant);
  });

  test.afterEach(async () => {
    await emptyCart(restaurant);
    const api = await apiAs("restaurant");
    for (const orderId of sentOrders.splice(0)) await cancelOrder(api, orderId);
    await api.dispose();
    await restaurant.context().close();
  });

  test("holds one store: another store's product asks to empty the cart first", async () => {
    const id = runId();
    const mine = `E2E Kajmak ${id}`;
    const theirs = `E2E Sir Breza ${id}`;
    const storeApi = await apiAs("store");
    await createProduct(storeApi, { name: mine });
    await storeApi.dispose();
    const brezaApi = await apiAs("brezaStore");
    await createProduct(brezaApi, { name: theirs });
    await brezaApi.dispose();

    await addToCart(restaurant, mine, "2");
    await expect(restaurant.getByRole("link", { name: "Korpa, 1 proizvod" })).toBeVisible();

    const card = await searchMarketplace(restaurant, theirs);
    await card.getByRole("button", { name: `Dodaj u korpu: ${theirs}` }).click();

    const question = restaurant.getByRole("dialog", { name: "Isprazniti korpu?" });
    await expect(
      question.getByText(`U korpi su proizvodi iz ${ACCOUNTS.store.businessName}. Narudžba može biti samo iz jedne prodavnice.`),
    ).toBeVisible();
    await question.getByRole("button", { name: "Isprazni i dodaj" }).click();
    await expect(card.getByRole("group", { name: `Količina u korpi: ${theirs}` })).toBeVisible();

    // A link clicked before the closed dialogs' Back lands would be undone by it.
    await settleOverlays(restaurant);
    await restaurant.getByRole("link", { name: "Korpa, 1 proizvod" }).click();
    await expect(restaurant).toHaveURL(/\/cart$/);
    await expect(restaurant.getByRole("link", { name: ACCOUNTS.brezaStore.businessName, exact: true })).toBeVisible();
    await expect(cartLine(restaurant, theirs)).toBeVisible();
    await expect(cartLine(restaurant, mine)).toHaveCount(0);
  });

  test("takes a new price and less stock with a toast, and a sold-out product must be removed", async () => {
    // It picks a pickup slot and sends (today; none is left after 23:30).
    skipUnlessMinutesLeft(PICKUP_SLOT_MINUTES, "no pickup time left today");
    const id = runId();
    const chicken = `E2E Piletina ${id}`;
    const milk = `E2E Mlijeko ${id}`;
    const cheese = `E2E Sir ${id}`;
    const storeApi = await apiAs("store");
    const chickenProduct = await createProduct(storeApi, { name: chicken, quantity: 10 });
    const milkProduct = await createProduct(storeApi, { name: milk, quantity: 5 });
    const cheeseProduct = await createProduct(storeApi, { name: cheese, quantity: 5, discounted_price: 3 });

    await addToCart(restaurant, chicken, "4");
    await addToCart(restaurant, milk, "2");
    await addToCart(restaurant, cheese, "1");

    // Before the cart is opened the cheese gets more expensive, the store sells chicken in its shop
    // (2 kg left) and the milk sells out.
    await setProductPrice(storeApi, cheeseProduct.id, 3.5);
    await recordShopSale(storeApi, chickenProduct.id, 8);
    await recordShopSale(storeApi, milkProduct.id, 5);
    await storeApi.dispose();

    await open(restaurant, "/cart");
    await expect(toast(restaurant, `${cheese}: nova cijena 3,50 KM`)).toBeVisible();
    await expect(toast(restaurant, `${chicken}: količina smanjena na 2 kg, toliko je dostupno.`)).toBeVisible();
    await expect(cartLine(restaurant, cheese).getByText("3,50 KM").first()).toBeVisible();
    await expect(cartLine(restaurant, chicken).getByTestId("cart-line-total")).toHaveText("4,00 KM");

    const milkLine = cartLine(restaurant, milk);
    await expect(milkLine.getByText("Više nije dostupno. Uklonite ga iz korpe.")).toBeVisible();
    await expect(milkLine.getByTestId("cart-stepper")).toHaveCount(0);
    await pickupSlots(restaurant).getByRole("button").first().click();
    await expect(restaurant.getByRole("button", { name: "Pošalji narudžbu" })).toBeDisabled();
    await expect(restaurant.getByTestId("cart-send-reason")).toHaveText("Uklonite proizvode koji više nisu dostupni.");

    await restaurant.getByRole("button", { name: "Ukloni nedostupne" }).click();
    await expect(restaurant.getByTestId("cart-line")).toHaveCount(2);
    await checkout(restaurant, { acceptPartial: true });
    sentOrders.push(await sentOrderId(restaurant));
    await expect(restaurant.getByText("Iznos 7,50 KM.", { exact: false })).toBeVisible();
  });

  test("with partial fulfilment off, a change while sending sends nothing; the cart adjusts and sends", async () => {
    // It picks a pickup slot and sends (today; none is left after 23:30).
    skipUnlessMinutesLeft(PICKUP_SLOT_MINUTES, "no pickup time left today");
    const bread = `E2E Hljeb ${runId()}`;
    const storeApi = await apiAs("store");
    const breadProduct = await createProduct(storeApi, { name: bread, quantity: 5 });

    await addToCart(restaurant, bread, "5");
    await open(restaurant, "/cart");
    await expect(cartLine(restaurant, bread)).toBeVisible();
    // The store sells in its shop while the cart is open.
    await recordShopSale(storeApi, breadProduct.id, 2);
    await storeApi.dispose();

    await checkout(restaurant, { acceptPartial: false });
    await expect(toast(restaurant, "Narudžba nije poslana jer se korpa u međuvremenu promijenila.")).toBeVisible();
    // The cart reloads and lowers the quantity to what is left.
    await expect(toast(restaurant, `${bread}: količina smanjena na 3 kg, toliko je dostupno.`)).toBeVisible();
    await expect(cartLine(restaurant, bread).getByTestId("cart-line-total")).toHaveText("6,00 KM");

    await restaurant.getByRole("button", { name: "Pošalji narudžbu" }).click();
    sentOrders.push(await sentOrderId(restaurant));
    await expect(restaurant.getByText("Iznos 6,00 KM.", { exact: false })).toBeVisible();
    await expect(restaurant.getByRole("link", { name: "Korpa", exact: true })).toBeVisible();
  });
});
