import { expect, test } from "@playwright/test";
import { API_URL, storageState, uniqueName } from "../support/accounts.js";
import { apiAs, cancelOrder, createProduct, setPinAs, simulateCourier } from "../support/api.js";
import { DELIVERY_READY_MINUTES, PICKUP_SLOT_MINUTES, skipUnlessMinutesLeft } from "../support/timeGuard.js";
import { emptyCart, open, reload, sentOrderId, storeOrderCard, toast } from "../support/ui.js";

// A restaurant chooses delivery in the cart (the mock provider): standard (as soon as possible,
// with the provider's 30–40 minute range) or scheduled for a slot today. The standard one is
// accepted by the store with a ready time, which books the delivery with its final price; the
// scheduled one shows its time on the order. Both seeded businesses are in Visoko and get a pin
// there for the test (removed again in afterEach, also when a test fails). The orders are closed
// there too (withdrawn while Pending, delivered by the mock courier once accepted): the seeded
// restaurant is shared, and orders left Pending count towards its limit of 10. Runs on desktop
// Chrome and on the iPhone project.
test.use({ storageState: storageState("restaurant") });

const VISOKO = { latitude: 43.9889, longitude: 18.1781 };

// The order a test sent and whether the store accepted it, closed in afterEach.
let sentId: number | null = null;
let accepted = false;

test.beforeEach(async ({ page }) => {
  // The store at the town centre, the restaurant about 2 km north-east: a short mock delivery.
  await setPinAs("store", VISOKO);
  await setPinAs("restaurant", { latitude: VISOKO.latitude + 0.015, longitude: VISOKO.longitude + 0.015 });
  await emptyCart(page);
});

test.afterEach(async ({ page }) => {
  if (sentId !== null) {
    const api = await apiAs(accepted ? "store" : "restaurant");
    if (accepted) {
      // A delivery order is completed by the courier's delivery, never by the store.
      await simulateCourier(api, sentId, "courier_assigned");
      await simulateCourier(api, sentId, "picked_up");
      await simulateCourier(api, sentId, "delivered");
    } else {
      await cancelOrder(api, sentId);
    }
    await api.dispose();
    sentId = null;
    accepted = false;
  }
  await emptyCart(page);
  await setPinAs("store", null);
  await setPinAs("restaurant", null);
});

// A product of the seeded store, 2 in the cart.
const fillCart = async (page: import("@playwright/test").Page, name: string) => {
  const storeApi = await apiAs("store");
  const product = await createProduct(storeApi, { name, unit: "kom", quantity: 5 });
  await storeApi.dispose();
  const added = await page.request.put(`${API_URL}/api/cart/items/${product.id}`, { data: { quantity: 2 } });
  expect(added.ok()).toBe(true);
};

test("a restaurant orders a standard delivery, and the store accepts it with a ready time", async ({ page, browser }) => {
  // Accepting needs a ready time today (30 minutes ahead here); near midnight there is none left.
  skipUnlessMinutesLeft(DELIVERY_READY_MINUTES, "no ready time left today");
  await fillCart(page, uniqueName("E2E Dostava Mlijeko"));

  await test.step("Dostava u korpi: standardna, 30–40 min, plaćanje kuriru", async () => {
    await open(page, "/cart");
    await page.getByTestId("method-delivery").click();
    await expect(page.getByRole("radio", { name: /Standardna/ })).toBeChecked();
    await expect(page.getByTestId("delivery-standard")).toContainText("Stiže za oko 30–40 min");
    await expect(page.getByTestId("delivery-address")).toContainText("plaćate kuriru gotovinom");
    await expect(page.getByRole("group", { name: /^Vrijeme preuzimanja danas/ })).toHaveCount(0);
    await expect(page.getByTestId("cart-send-choice")).toHaveText("Dostava · standardna, 30–40 min");
    await expect(page.getByTestId("cart-summary")).toContainText("Dostava");
  });

  await test.step("Slanje bez termina", async () => {
    await page.getByRole("button", { name: "Pošalji narudžbu" }).click();
    sentId = await sentOrderId(page);
    await expect(page.getByText(/^Standardna dostava, dolazak u restoran oko \d{2}:\d{2}\./)).toBeVisible();
  });

  await test.step("Stranica narudžbe pokazuje dostavu", async () => {
    await page.getByRole("link", { name: "Pogledaj narudžbu" }).click();
    await expect(page.getByTestId("money-card")).toContainText(/Proizvodi .+ · Dostava .+ \(okvirno\)/);
    // The address and the type are under "Detalji narudžbe" (collapsed at first).
    await page.getByRole("button", { name: /Detalji narudžbe/ }).click();
    await expect(page.getByText("Branilaca 2, Visoko")).toBeVisible();
    await expect(page.getByText("Standardna dostava")).toBeVisible();
  });

  await test.step("Prodavnica prihvata s vremenom spremnosti, dostava se naručuje", async () => {
    const storeContext = await browser.newContext({ storageState: storageState("store") });
    const store = await storeContext.newPage();
    await open(store, `/orders/${sentId}`);
    await store.getByRole("button", { name: "Prihvati", exact: true }).click();
    const dialog = store.getByRole("dialog");
    await dialog.getByRole("button", { name: "Potvrdi odluku" }).click();
    const ready = dialog.getByTestId("ready-time");
    await expect(ready.getByText("Kada će narudžba biti spremna za kurira?")).toBeVisible();
    await ready.getByRole("button", { name: "30 minuta" }).click();
    await dialog.getByRole("button", { name: "Sačuvaj odluku" }).click();
    await expect(toast(store, "Odluka o narudžbi je sačuvana.")).toBeVisible();
    // Only once the server took the decision: afterEach then lets the courier deliver it,
    // otherwise it withdraws the order (a Pending one has no delivery to simulate).
    accepted = true;
    await expect(store.getByText("Dostava naručena, čeka kurira")).toBeVisible();
    await expect(store.getByText("Standardna dostava")).toBeVisible();
    await storeContext.close();
  });

  await test.step("Restoran vidi konačnu cijenu i iznos za kurira", async () => {
    await reload(page);
    await expect(page.getByTestId("hero-title")).toHaveText("Prihvaćeno");
    const money = page.getByTestId("money-card");
    await expect(money).toContainText("Kuriru plaćate gotovinom");
    await expect(money).toContainText(/Proizvodi .+ · Dostava .+ \(konačno\)/);
  });
});

test("a restaurant schedules a delivery for a time today, and the order shows it", async ({ page, browser }) => {
  // The e2e store picks up all day, so the last slot today is 23:30.
  skipUnlessMinutesLeft(PICKUP_SLOT_MINUTES, "no delivery time left today");
  const productName = uniqueName("E2E Zakazano Jogurt");
  await fillCart(page, productName);
  await open(page, "/cart");
  await page.getByTestId("method-delivery").click();
  await page.getByTestId("delivery-scheduled").click();
  await expect(page.getByTestId("cart-send-choice")).toHaveText("Dostava · izaberite termin");
  await expect(page.getByRole("button", { name: "Pošalji narudžbu" })).toBeDisabled();
  await expect(page.getByTestId("cart-send-reason")).toHaveText("Izaberite termin dostave.");

  const slots = page.getByRole("group", { name: /^Termin dostave danas/ }).getByRole("button");
  const slot = slots.last();
  const time = ((await slot.textContent()) ?? "").trim();
  await slot.click();
  await expect(slot).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("cart-send-choice")).toHaveText(`Dostava · zakazano za danas u ${time}`);
  await page.getByRole("button", { name: "Pošalji narudžbu" }).click();
  sentId = await sentOrderId(page);
  await expect(page.getByText(`Dostava zakazana za danas u ${time}.`, { exact: false })).toBeVisible();

  await page.getByRole("link", { name: "Pogledaj narudžbu" }).click();
  await page.getByRole("button", { name: /Detalji narudžbe/ }).click();
  await expect(page.getByText(`Zakazano za ${time}`)).toBeVisible();

  // The store sees it on the order's card.
  const storeContext = await browser.newContext({ storageState: storageState("store") });
  const store = await storeContext.newPage();
  const card = await storeOrderCard(store, productName);
  await expect(card.getByTestId("order-delivery-mode")).toHaveText(`Zakazano za ${time}`);
  await storeContext.close();
});
