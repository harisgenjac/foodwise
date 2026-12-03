import { expect, test } from "@playwright/test";
import { ACCOUNTS, runId, storageState } from "../support/accounts.js";
import { myOrderCard, open, orderFromMarketplace, pickupCard, reload, storeOrderCard, toast } from "../support/ui.js";

test("a store publishes a product, a restaurant orders it and the store hands it over", async ({ browser }) => {
  const productName = `E2E Mlijeko ${runId()}`;
  const storeContext = await browser.newContext({ storageState: storageState("store") });
  const restaurantContext = await browser.newContext({ storageState: storageState("restaurant") });
  const store = await storeContext.newPage();
  const restaurant = await restaurantContext.newPage();

  // The store publishes a product.
  await open(store, "/add-product");
  await store.getByLabel("Naziv proizvoda").fill(productName);
  await store.getByRole("button", { name: "Mliječni proizvodi" }).click();
  await store.getByLabel("Originalna cijena").fill("4");
  await store.getByLabel("Snižena cijena").fill("2");
  await store.getByLabel("Količina").fill("10");
  await store.getByLabel("Jedinica mjere").selectOption({ label: "kilogram (kg)" });
  await store.getByRole("button", { name: "Za 3 dana" }).click();
  await store.getByRole("button", { name: "Dodaj proizvod" }).click();
  await expect(toast(store, "Proizvod uspješno kreiran.")).toBeVisible();

  // The restaurant orders part of it for today (the first pickup slot) and gets the order's code.
  const { code, time } = await orderFromMarketplace(restaurant, productName, { quantity: "4" });

  // The store sees the order and accepts everything.
  const card = await storeOrderCard(store, productName);
  await expect(card.getByText(`Narudžba #${code}`)).toBeVisible();
  await expect(card.getByText("Na čekanju")).toBeVisible();
  await expect(card.getByText(ACCOUNTS.restaurant.businessName)).toBeVisible();
  await card.getByRole("button", { name: "Prihvati", exact: true }).click();
  const decision = store.getByRole("dialog", { name: `Odluka o narudžbi #${code}` });
  await decision.getByRole("button", { name: "Potvrdi odluku" }).click();
  await expect(decision.getByText("Prihvatate cijelu narudžbu (1 stavka) · 8.00 KM")).toBeVisible();
  await decision.getByRole("button", { name: "Sačuvaj odluku" }).click();
  await expect(toast(store, "Odluka o narudžbi je sačuvana.")).toBeVisible();

  // The store sees it under Pickups, today.
  await open(store, "/pickups");
  await store.getByRole("tab", { name: /Danas/ }).click();
  await expect(pickupCard(store, productName).getByText(ACCOUNTS.restaurant.businessName)).toBeVisible();

  // The restaurant follows it on My orders: accepted, picked up today at the chosen time.
  await open(restaurant, "/my-orders");
  const myOrder = myOrderCard(restaurant, productName);
  await expect(myOrder.getByText(ACCOUNTS.store.businessName)).toBeVisible();
  await expect(myOrder.getByTestId("order-status")).toHaveText("Potvrđeno");
  await expect(myOrder.getByTestId("order-when")).toHaveText(`Danas · ${time}`);

  // It cannot be marked picked up before it is ready: Predaja points to Priprema.
  const pickup = pickupCard(store, productName);
  await expect(pickup.getByRole("button", { name: "Označi kao preuzeto" })).toBeDisabled();
  await expect(pickup.getByText("Prvo označite narudžbu kao spremnu u Pripremi.")).toBeVisible();
  await pickup.getByRole("link", { name: "Otvori u pripremi" }).click();

  // Priprema opens the order: the store checks every item and marks it ready.
  await expect(store).toHaveURL(new RegExp(`/packing\\?order=${code}$`));
  const preparation = store.getByTestId("preparation-order");
  await expect(preparation.getByRole("link", { name: `Narudžba #${code}` })).toBeVisible();
  const markReady = preparation.getByRole("button", { name: "Označi kao spremno" });
  await expect(markReady).toBeDisabled();
  await preparation.getByRole("checkbox", { name: `Spremljeno: ${productName}` }).check();
  await expect(preparation.getByText("1 od 1 spremljeno")).toBeVisible();
  await markReady.click();
  await expect(toast(store, "Narudžba je označena kao spremna.")).toBeVisible();
  await store.getByRole("tab", { name: /Spremno/ }).click();
  await expect(store.getByTestId("preparation-row").filter({ hasText: `#${code}` })).toBeVisible();

  // The store marks the whole order picked up.
  await open(store, "/pickups");
  await store.getByRole("tab", { name: /Danas/ }).click();
  await pickupCard(store, productName).getByRole("button", { name: "Označi kao preuzeto" }).click();
  await store
    .getByRole("dialog", { name: "Potvrditi preuzimanje?" })
    .getByRole("button", { name: "Potvrdi preuzimanje" })
    .click();
  await expect(toast(store, "Narudžba je označena kao preuzeta.")).toBeVisible();

  // The restaurant finds it picked up in its history and gets the notification, which opens the order.
  await reload(restaurant);
  await restaurant.getByRole("tab", { name: /Historija/ }).click();
  const historyRow = restaurant.getByRole("table", { name: "Historija narudžbi" }).getByRole("row").filter({ hasText: productName });
  await expect(historyRow.getByRole("cell", { name: "Preuzeto", exact: true })).toBeVisible();
  await open(restaurant, "/notifications");
  await restaurant.getByText(`Preuzimanje narudžbe #${code} je potvrđeno.`).click();
  await expect(restaurant.getByTestId("order-hero").getByText(`Narudžba #${code}`, { exact: true })).toBeVisible();
  await expect(restaurant.getByText("Preuzeto", { exact: true }).first()).toBeVisible();

  await storeContext.close();
  await restaurantContext.close();
});
