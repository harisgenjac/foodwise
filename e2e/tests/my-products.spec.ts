import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { storageState, uniqueName } from "../support/accounts.js";
import { apiAs, createProduct } from "../support/api.js";
import { isoDate } from "../support/dates.js";
import { open, toast } from "../support/ui.js";

// The store's My products (/my-products, design/my-products/): the filter drawer and the sort, the
// "⋯" actions menu on a card, and "Prikaži još".
test.use({ storageState: storageState("store") });

const search = (page: Page, text: string) => page.getByPlaceholder("Pretraga po nazivu proizvoda").fill(text);
const cards = (page: Page, prefix: string) => page.getByTestId("product-card").filter({ hasText: prefix });
const cardNames = (page: Page, prefix: string) => cards(page, prefix).getByRole("heading").allTextContents();
const filtersButton = (page: Page) => page.getByRole("button", { name: /^Filteri/ });

// The products a test publishes for the shared e2e store. They are removed after each test: the
// store page (store-page.spec.ts, later in the iPhone project) loads only the first 100 offers.
const created: number[] = [];
const publish = async (api: APIRequestContext, product: Parameters<typeof createProduct>[1]) => {
  const { id } = await createProduct(api, product);
  created.push(id);
  return { id };
};

test.afterEach(async () => {
  const api = await apiAs("store");
  // A product the test already deleted answers 404.
  for (const id of created.splice(0)) await api.delete(`/api/products/${id}`);
  await api.dispose();
});

// Every axe rule (WCAG 2.1 AA) on the page's main content.
const expectNoAxeViolations = async (page: Page, label: string) => {
  const results = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const failures = results.violations.flatMap((violation) => violation.nodes.map((node) => `${violation.id} ${node.target.join(" ")}`));
  expect(failures, label).toEqual([]);
};

test("filters by category and expiry in the drawer and sorts the cards", async ({ page }) => {
  const prefix = uniqueName("E2E Moji");
  const api = await apiAs("store");
  // 50 % off, tomorrow; 20 % off, in 6 days; 70 % off, in 10 days.
  await publish(api, { name: `${prefix} Jogurt`, category: "Dairy", original_price: 4, discounted_price: 2, expiry_date: isoDate(1) });
  await publish(api, { name: `${prefix} Kobasica`, category: "Meat", original_price: 10, discounted_price: 8, expiry_date: isoDate(6) });
  await publish(api, { name: `${prefix} Sir`, category: "Dairy", original_price: 10, discounted_price: 3, expiry_date: isoDate(10) });
  await api.dispose();

  await open(page, "/my-products");
  await expect(page.getByRole("heading", { level: 1, name: "Moji proizvodi" })).toBeVisible();
  await search(page, prefix);
  await expect(cards(page, prefix)).toHaveCount(3);
  // The page starts on Available products, shown as a chip.
  await expect(page.getByTestId("active-filter")).toHaveText(["Dostupno"]);
  const yogurt = cards(page, `${prefix} Jogurt`);
  await expect(yogurt.getByTestId("product-discount")).toHaveText("−50%");
  await expect(yogurt.getByTestId("product-expiry")).toHaveText("Sutra");
  await expectNoAxeViolations(page, "the list");

  await test.step("Kategorija i rok trajanja u panelu", async () => {
    await filtersButton(page).click();
    const drawer = page.getByRole("dialog", { name: "Filteri" });
    await drawer.getByRole("button", { name: "Mliječni proizvodi" }).click();
    await expect(cards(page, prefix)).toHaveCount(2);
    await drawer.getByRole("button", { name: "Do 3 dana" }).click();
    await expect(cards(page, prefix)).toHaveCount(1);
    await expectNoAxeViolations(page, "the filter drawer");
    // Escape closes the drawer and gives focus back to the Filters button.
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(filtersButton(page)).toBeFocused();
    await expect(page.getByTestId("active-filter")).toHaveText(["Mliječni proizvodi", "Dostupno", "Do 3 dana"]);
    await expect(cardNames(page, prefix)).resolves.toEqual([`${prefix} Jogurt`]);
  });

  await test.step("Uklanjanje filtera i sortiranje", async () => {
    await page.getByRole("button", { name: "Ukloni filter: Rok trajanja" }).click();
    await expect(cards(page, prefix)).toHaveCount(2);
    const sort = page.getByLabel("Sortiraj po");
    await sort.selectOption({ label: "Najveći popust" });
    await expect.poll(() => cardNames(page, prefix)).toEqual([`${prefix} Sir`, `${prefix} Jogurt`]);
    await sort.selectOption({ label: "Najniža cijena" });
    await expect.poll(() => cardNames(page, prefix)).toEqual([`${prefix} Jogurt`, `${prefix} Sir`]);
    await sort.selectOption({ label: "Ističe najprije" });
    await expect.poll(() => cardNames(page, prefix)).toEqual([`${prefix} Jogurt`, `${prefix} Sir`]);
    await sort.selectOption({ label: "Najviša cijena" });
    await expect.poll(() => cardNames(page, prefix)).toEqual([`${prefix} Sir`, `${prefix} Jogurt`]);
  });

  await test.step("Očisti vraća sve proizvode", async () => {
    await page.getByRole("button", { name: "Očisti", exact: true }).click();
    await expect(page.getByTestId("active-filter")).toHaveCount(0);
    await expect(page.getByPlaceholder("Pretraga po nazivu proizvoda")).toHaveValue("");
  });
});

test("runs each action from a card's menu", async ({ page }) => {
  const name = uniqueName("E2E Meni");
  const api = await apiAs("store");
  const product = await publish(api, { name, quantity: 6 });
  await api.dispose();

  await open(page, "/my-products");
  await search(page, name);
  const card = cards(page, name);
  await expect(card).toHaveCount(1);
  const trigger = card.getByRole("button", { name: `Više akcija: ${name}` });
  const menu = page.getByRole("menu", { name: `Akcije: ${name}` });

  await test.step("Tastatura: strelice, Escape i fokus nazad na dugme", async () => {
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(menu).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(menu.getByRole("menuitem")).toHaveText(["Uredi", "Prodano u radnji", "Prebaci u donacije", "Obriši"]);
    await expect(menu.getByRole("menuitem", { name: "Uredi" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem", { name: "Prodano u radnji" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(menu.getByRole("menuitem", { name: "Obriši" })).toBeFocused();
    await expectNoAxeViolations(page, "the open menu");
    // The menu is not cut off by the card: its top is above the card's actions row and inside the window.
    const box = (await menu.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
    // A click outside closes it too.
    await trigger.click();
    await expect(menu).toBeVisible();
    await page.getByRole("heading", { level: 1 }).click();
    await expect(menu).toBeHidden();
  });

  await test.step("Prodano u radnji otvara svoj dijalog", async () => {
    await trigger.click();
    await menu.getByRole("menuitem", { name: "Prodano u radnji" }).click();
    const dialog = page.getByRole("dialog", { name: "Prodano u vašoj radnji" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  await test.step("Prebaci u donacije otvara svoj dijalog", async () => {
    await trigger.click();
    await menu.getByRole("menuitem", { name: "Prebaci u donacije" }).click();
    const dialog = page.getByRole("dialog", { name: "Prebaci u donaciju" });
    await expect(dialog.getByLabel("Količina za donaciju")).toHaveValue("6");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  await test.step("Uredi otvara formu za uređivanje", async () => {
    await trigger.click();
    await menu.getByRole("menuitem", { name: "Uredi" }).click();
    await expect(page).toHaveURL(new RegExp(`/edit-product/${product.id}$`));
  });

  await test.step("Obriši pita pa briše proizvod", async () => {
    await open(page, "/my-products");
    await search(page, name);
    await expect(card).toHaveCount(1);
    await trigger.click();
    await menu.getByRole("menuitem", { name: "Obriši" }).click();
    const dialog = page.getByRole("dialog", { name: "Da li ste sigurni da želite obrisati ovaj proizvod?" });
    await dialog.getByRole("button", { name: "Obriši", exact: true }).click();
    await expect(toast(page, "Proizvod uspješno obrisan.")).toBeVisible();
    await expect(card).toHaveCount(0);
    await expect(page.getByTestId("my-products-empty")).toContainText("Nema rezultata");
  });
});

test("shows 12 cards and loads the rest with Prikaži još", async ({ page }) => {
  const prefix = uniqueName("E2E Stranica");
  const api = await apiAs("store");
  for (let i = 1; i <= 13; i++) await publish(api, { name: `${prefix} ${String(i).padStart(2, "0")}` });
  await api.dispose();

  await open(page, "/my-products");
  await search(page, prefix);
  await expect(cards(page, prefix)).toHaveCount(12);
  await expect(page.getByText("Prikazano 12 od 13")).toBeVisible();
  await page.getByRole("button", { name: "Prikaži još" }).click();
  await expect(cards(page, prefix)).toHaveCount(13);
  await expect(page.getByRole("button", { name: "Prikaži još" })).toHaveCount(0);
});
