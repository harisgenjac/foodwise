import { expect, test, type Page } from "@playwright/test";
import { storageState, uniqueName } from "../support/accounts.js";
import { apiAs, createProduct } from "../support/api.js";
import { sarajevoDate, isoDate } from "../support/dates.js";
import { dialogWith, expectNotInMarketplace, open, searchMarketplace, toast } from "../support/ui.js";

test("a store donates a product's free quantity and returns it to the offer", async ({ browser }) => {
  const productName = uniqueName("E2E Donacija");
  const storeApi = await apiAs("store");
  await createProduct(storeApi, { name: productName, quantity: 5, unit: "kg", category: "Vegetables", expiry_date: isoDate(4) });
  await storeApi.dispose();

  const storeContext = await browser.newContext({ storageState: storageState("store") });
  const restaurantContext = await browser.newContext({ storageState: storageState("restaurant") });
  const store = await storeContext.newPage();
  const restaurant = await restaurantContext.newPage();
  const donationCard = store
    .getByTestId("donation-card")
    .filter({ has: store.getByRole("heading", { name: productName }) });

  await test.step("Restoran vidi ponudu", async () => {
    await expect(await searchMarketplace(restaurant, productName)).toHaveCount(1);
  });

  await test.step("Prodavnica prebacuje cijelu slobodnu količinu u donacije", async () => {
    await open(store, "/my-products");
    await store.getByPlaceholder("Pretraga po nazivu proizvoda").fill(productName);
    const card = store.getByTestId("product-card").filter({ has: store.getByRole("heading", { name: productName }) });
    await card.getByRole("button", { name: `Više akcija: ${productName}` }).click();
    await store.getByRole("menuitem", { name: "Prebaci u donacije" }).click();
    const dialog = dialogWith(store, "Slobodna količina ide u donacije");
    await expect(dialog.getByText("Dostupno: 5 kilogram (kg)")).toBeVisible();
    await expect(dialog.getByLabel("Količina za donaciju")).toHaveValue("5");
    await dialog.getByRole("button", { name: "Prebaci", exact: true }).click();
    await expect(toast(store, "Proizvod je prebačen u donacije.")).toBeVisible();
  });

  await test.step("Donacija je na stranici Doniraj hranu, ponuda nestaje", async () => {
    await open(store, "/donate-food");
    await expect(store.getByRole("heading", { level: 1, name: "Doniraj hranu" })).toBeVisible();
    await expect(donationCard).toHaveCount(1);
    for (const text of ["Besplatno", "Povrće", "5 kg", `${sarajevoDate(4).replaceAll("/", ".")}.`]) {
      await expect(donationCard.getByText(text, { exact: true }).first()).toBeVisible();
    }
    await expectNotInMarketplace(restaurant, productName);
  });

  await test.step("Prodavnica uklanja donaciju i vraća proizvod u ponudu", async () => {
    await donationCard.getByRole("button", { name: "Obriši" }).click();
    await dialogWith(store, "Ukloniti donaciju?").getByRole("button", { name: "Vrati u ponudu" }).click();
    await expect(toast(store, "Proizvod je vraćen u ponudu.")).toBeVisible();
    await expect(donationCard).toHaveCount(0);
    const offer = await searchMarketplace(restaurant, productName);
    await expect(offer).toHaveCount(1);
    await expect(offer.getByText("Dostupno: 5 kg")).toBeVisible();
  });

  await storeContext.close();
  await restaurantContext.close();
});

const expectNoHorizontalScroll = async (page: Page) => {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
};

test.describe("a restaurant's donation", () => {
  test.use({ storageState: storageState("restaurant") });

  test("is created paid with a suggested image, filtered, edited and deleted", async ({ page }) => {
    const name = uniqueName("E2E Rižoto");
    const renamed = `${name} 2`;
    const card = (cardName: string) =>
      page.getByTestId("donation-card").filter({ has: page.getByRole("heading", { name: cardName, exact: true }) });

    await test.step("Restoran objavljuje donaciju uz plaćanje s predloženom slikom", async () => {
      await open(page, "/donate-food/new");
      await page.getByTestId("donation-type-SPONSORED").click();
      await expect(page.getByRole("radio", { name: /Donacija uz plaćanje/ })).toBeChecked();
      await page.getByLabel("Naziv").fill(name);
      // A restaurant starts on ready meals in portions.
      await expect(page.getByRole("button", { name: "Gotova jela" })).toHaveAttribute("aria-pressed", "true");
      await page.getByRole("button", { name: "Predložene slike" }).click();
      const gallery = page.getByRole("dialog");
      await gallery.getByRole("button", { name: "Predložena slika 6" }).click();
      await gallery.getByRole("button", { name: "Odaberi sliku" }).click();
      await expect(page.getByRole("button", { name: "Ukloni sliku" })).toBeVisible();
      await page.getByLabel("Količina", { exact: true }).fill("17");
      await page.getByLabel("Vrijednost po jedinici").fill("4");
      await page.getByLabel("Donator plaća po jedinici").fill("1.5");
      await page.getByRole("button", { name: "Sutra", exact: true }).click();
      await expect(page.getByTestId("donation-preview").getByText("1,50 KM / porcija")).toBeVisible();
      await page.getByRole("button", { name: "Objavi donaciju" }).click();
      await expect(toast(page, "Donacija je objavljena.")).toBeVisible();
      await expect(page).toHaveURL(/\/donate-food$/);
    });

    await test.step("Donacija je na listi i ostaje kad se filtrira po Uz plaćanje", async () => {
      await page.getByPlaceholder("Pretraga po nazivu").fill(name);
      await expect(card(name)).toHaveCount(1);
      for (const text of ["Uz plaćanje", "Gotova jela", "Aktivna", "1,50 KM / porcija", "17 porcija", "Sutra"]) {
        await expect(card(name).getByText(text, { exact: true })).toBeVisible();
      }
      await page.getByRole("button", { name: "Filteri" }).click();
      const panel = page.getByRole("dialog", { name: "Filteri" });
      await panel.getByRole("button", { name: "Besplatna", exact: true }).click();
      await expect(card(name)).toHaveCount(0);
      await panel.getByRole("button", { name: "Uz plaćanje", exact: true }).click();
      await expect(card(name)).toHaveCount(1);
      await panel.getByRole("button", { name: "Zatvori", exact: true }).click();
      await expect(page.getByTestId("active-filter")).toHaveText(/Uz plaćanje/);
      await expect(page.getByTestId("filter-count")).toHaveText(/1$/);
    });

    await test.step("Na telefonu nema horizontalnog skrolanja", async () => {
      await page.setViewportSize({ width: 375, height: 800 });
      await expectNoHorizontalScroll(page);
      await card(name).getByRole("link", { name: `Uredi donaciju ${name}` }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Uredi donaciju" })).toBeVisible();
      await expectNoHorizontalScroll(page);
      await page.setViewportSize({ width: 1280, height: 800 });
    });

    await test.step("Restoran mijenja naziv donacije", async () => {
      await expect(page.getByRole("button", { name: "Ukloni sliku" })).toBeVisible();
      await page.getByLabel("Naziv").fill(renamed);
      await page.getByRole("button", { name: "Sačuvaj izmjene" }).click();
      await expect(toast(page, "Donacija je uspješno ažurirana.")).toBeVisible();
      await page.getByPlaceholder("Pretraga po nazivu").fill(renamed);
      await expect(card(renamed)).toHaveCount(1);
    });

    await test.step("Restoran briše donaciju", async () => {
      await card(renamed).getByRole("button", { name: `Obriši donaciju ${renamed}` }).click();
      await dialogWith(page, "Obrisati donaciju?").getByRole("button", { name: "Obriši", exact: true }).click();
      await expect(toast(page, "Donacija je obrisana.")).toBeVisible();
      await expect(card(renamed)).toHaveCount(0);
    });
  });
});
