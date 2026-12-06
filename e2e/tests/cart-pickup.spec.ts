import { expect, test, type Page } from "@playwright/test";
import { runId, storageState } from "../support/accounts.js";
import { apiAs, cancelOrder, createProduct } from "../support/api.js";
import { PICKUP_SLOT_MINUTES, skipUnlessMinutesLeft } from "../support/timeGuard.js";
import { addToCart, emptyCart, myOrderCard, open, pickupSlots, sentOrderId } from "../support/ui.js";

// A pickup from the cart is only for today (docs/product.md): the restaurant picks one of today's
// slots (the e2e store picks up all day, so they run to 23:30), sends, and My orders shows it today
// at that time. The cart page also fits a 375 px phone. The seeded restaurant is shared by the
// specs, so the test starts and ends with an empty cart and cancels its order.

const expectNoSideScroll = async (page: Page, what: string) => {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, what).toBeLessThanOrEqual(innerWidth);
};

test.use({ storageState: storageState("restaurant") });

let sentId: number | null = null;

test.afterEach(async ({ page }) => {
  await emptyCart(page);
  if (sentId !== null) {
    const api = await apiAs("restaurant");
    await cancelOrder(api, sentId);
    await api.dispose();
    sentId = null;
  }
});

test("a restaurant picks a pickup time today and sends the order", async ({ page }) => {
  skipUnlessMinutesLeft(PICKUP_SLOT_MINUTES, "no pickup time left today");
  const productName = `E2E Preuzimanje Sir ${runId()}`;
  const storeApi = await apiAs("store");
  await createProduct(storeApi, { name: productName, quantity: 10 });
  await storeApi.dispose();
  await emptyCart(page);
  await addToCart(page, productName, "2");
  await open(page, "/cart");

  await test.step("Termini su samo za danas, bez datuma", async () => {
    await expect(page.getByRole("radio", { name: /Preuzimanje/ })).toBeChecked();
    await expect(page.getByLabel("Datum preuzimanja")).toHaveCount(0);
    await expect(page.getByTestId("cart-send-choice")).toHaveText("Preuzimanje · izaberite termin");
    await expect(page.getByRole("button", { name: "Pošalji narudžbu" })).toBeDisabled();
    await expect(page.getByTestId("cart-send-reason")).toHaveText("Izaberite vrijeme preuzimanja.");
  });

  const slot = pickupSlots(page).getByRole("button").first();
  const time = ((await slot.textContent()) ?? "").trim();

  await test.step("Na telefonu (375 px) nema vodoravnog pomicanja", async () => {
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 375, height: 812 });
    await expectNoSideScroll(page, "/cart at 375 px");
    await page.getByTestId("method-delivery").click();
    await expectNoSideScroll(page, "/cart with delivery at 375 px");
    await page.getByTestId("method-pickup").click();
    await page.setViewportSize(size);
  });

  await test.step("Izabrani termin i slanje", async () => {
    await slot.click();
    await expect(page.getByTestId("cart-send-choice")).toHaveText(`Preuzimanje · danas u ${time}`);
    await page.getByRole("button", { name: "Pošalji narudžbu" }).click();
    sentId = await sentOrderId(page);
    await expect(page.getByText(`Preuzimanje danas u ${time}.`)).toBeVisible();
  });

  await test.step("Moje narudžbe: danas u izabrano vrijeme", async () => {
    await open(page, "/my-orders");
    await expect(myOrderCard(page, productName).getByTestId("order-when")).toHaveText(`Danas · ${time}`);
  });
});
