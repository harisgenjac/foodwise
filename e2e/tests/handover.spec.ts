import AxeBuilder from "@axe-core/playwright";
import { expect, request, test, type APIRequestContext, type Page } from "@playwright/test";
import { API_URL, storageState, uniqueName } from "../support/accounts.js";
import { acceptOrder, apiAs, createProduct, createStoreWithoutPlan, prepareOrder, sendOrder } from "../support/api.js";
import { sarajevoMinutesNow } from "../support/dates.js";
import { handoverRow, open, toast } from "../support/ui.js";

// Predaja (/pickups): today's orders marked ready in Priprema, the order code box, the handover
// confirmation and the Predano history. Two pickup orders for later today are sent by a fresh
// restaurant (the seeded one may be at its limit of 10 pending orders) and accepted through the API;
// only one is marked ready. Orders still open at the end are handed over in afterEach, as the seeded
// store is shared. Runs on desktop Chrome and on the iPhone project.
test.use({ storageState: storageState("store") });

const openOrders: { id: number; prepared: boolean }[] = [];
let restaurant: APIRequestContext | null = null;

// WCAG 2.1 A/AA over the page content (the shared layout is checked elsewhere).
const expectAccessible = async (page: Page, label: string, include = "main") => {
  const results = await new AxeBuilder({ page }).include(include).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const failures = results.violations.flatMap((violation) => violation.nodes.map((node) => `${violation.id} ${node.target.join(" ")}`));
  expect(failures, label).toEqual([]);
};

test.afterEach(async () => {
  const store = await apiAs("store");
  for (const order of openOrders.splice(0)) {
    if (!order.prepared) await prepareOrder(store, order.id);
    await store.post(`/api/orders/${order.id}/complete`);
  }
  await store.dispose();
  await restaurant?.dispose();
  restaurant = null;
});

test("Predaja finds a ready pickup by its code, hands it over and shows it under Predano", async ({ page }) => {
  // A pickup time must still be ahead; near midnight there is no "later today" left.
  test.skip(sarajevoMinutesNow() > 23 * 60 + 40, "no pickup time left today");
  const productName = uniqueName("E2E Predaja Hljeb");
  const store = await apiAs("store");
  const fresh = await createStoreWithoutPlan("RESTAURANT");
  restaurant = await request.newContext({ baseURL: API_URL, storageState: fresh.storageState });
  const product = await createProduct(store, { name: productName, unit: "kg", quantity: 10 });
  const ready = await sendOrder(restaurant, product.id, 2, "23:50");
  const preparing = await sendOrder(restaurant, product.id, 1, "23:55");
  for (const order of [ready, preparing]) {
    await acceptOrder(store, order.id);
    openOrders.push({ id: order.id, prepared: false });
  }
  await prepareOrder(store, ready.id);
  openOrders[0]!.prepared = true;
  await store.dispose();

  await open(page, "/pickups");
  await expect(page.getByRole("heading", { level: 1, name: "Predaja" })).toBeVisible();
  const row = handoverRow(page, ready.code);
  const codeBox = page.getByRole("textbox", { name: "Kod narudžbe" });

  await test.step("Danas: samo spremne narudžbe", async () => {
    await expect(page.getByRole("tab", { name: /Danas/ })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tab")).toHaveCount(2);
    await expect(row).toBeVisible();
    await expect(row).toContainText("23:50");
    await expect(row).toContainText("Restoran dolazi");
    await expect(row).toContainText(`${productName} 2 kg`);
    await expect(row.getByRole("link", { name: `#${ready.code}` })).toHaveAttribute("href", `/orders/${ready.id}`);
    // Still in preparation: not on Predaja.
    await expect(handoverRow(page, preparing.code)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Sve \d+$/ })).toHaveAttribute("aria-pressed", "true");
    await expectAccessible(page, "Danas");
  });

  await test.step("Kod: poklapanje i nepoznat kod", async () => {
    await codeBox.fill(preparing.code);
    await expect(page.getByText("Nema spremne narudžbe s tim kodom za danas.")).toBeVisible();
    await codeBox.fill(`#${ready.code.slice(0, 2).toLowerCase()}`);
    await expect(row).toHaveAttribute("data-highlighted", "true");
    await expect(page.getByText("Nema spremne narudžbe s tim kodom za danas.")).toHaveCount(0);
  });

  await test.step("Predaj: potvrda i predaja", async () => {
    await codeBox.fill(ready.code);
    await codeBox.press("Enter");
    const dialog = page.getByRole("dialog", { name: `Predati narudžbu #${ready.code}?` });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId("handover-confirm-items")).toContainText(productName);
    await expect(dialog.getByTestId("handover-confirm-items")).toContainText("2 kg");
    await expect(dialog).toContainText("Predaja se ne može poništiti. Restoran dobija obavijest.");
    await expectAccessible(page, "potvrda", "[role=dialog]");
    await dialog.getByRole("button", { name: "Predaj", exact: true }).click();
    await expect(toast(page, "Narudžba je označena kao preuzeta.")).toBeVisible();
    openOrders.shift();
    await expect(row).toHaveCount(0);
    await expect(codeBox).toHaveValue("");
  });

  await test.step("Predano: narudžba je u historiji", async () => {
    await page.getByRole("tab", { name: "Predano" }).click();
    await page.getByRole("searchbox", { name: "Pretraga" }).fill(`#${ready.code}`);
    // The table row from md up, a card on phones.
    const history = page
      .getByTestId(`handover-history-${ready.id}`)
      .or(page.getByTestId("data-card").filter({ hasText: `#${ready.code}` }))
      .filter({ visible: true });
    await expect(history).toBeVisible();
    await expect(history).toContainText("Preuzeto");
    await expect(history).toContainText(`${productName} 2 kg`);
    await expectAccessible(page, "Predano");
  });
});
