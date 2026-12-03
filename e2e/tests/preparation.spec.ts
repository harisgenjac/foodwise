import AxeBuilder from "@axe-core/playwright";
import { expect, request, test, type APIRequestContext, type Page } from "@playwright/test";
import { API_URL, storageState, uniqueName } from "../support/accounts.js";
import { acceptOrder, apiAs, cancelOrder, completeOrder, createProduct, createStoreWithoutPlan, sendOrder } from "../support/api.js";
import { sarajevoMinutesNow } from "../support/dates.js";
import { open, toast } from "../support/ui.js";

// Priprema (/packing): today's accepted orders by ready time, the item checkboxes, Spremno and
// back, the print menu and the print view. Two pickup orders for later today are sent and accepted
// through the API. A fresh restaurant sends them: the seeded one keeps pending orders from other
// specs and may already be at its limit of 10. The orders are closed in afterEach (marked ready and
// picked up once accepted, withdrawn otherwise), as the seeded store is shared. The handover after
// Priprema is in order-flow.spec.ts. Runs on desktop Chrome and on the iPhone project.
test.use({ storageState: storageState("store") });

const sent: { id: number; accepted: boolean }[] = [];
let restaurant: APIRequestContext | null = null;

// WCAG 2.1 A/AA over the page content (the shared layout is checked elsewhere).
const expectAccessible = async (page: Page, label: string) => {
  const results = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const failures = results.violations.flatMap((violation) => violation.nodes.map((node) => `${violation.id} ${node.target.join(" ")}`));
  expect(failures, label).toEqual([]);
};

test.afterEach(async () => {
  const store = await apiAs("store");
  for (const order of sent.splice(0)) {
    if (order.accepted) await completeOrder(store, order.id);
    else if (restaurant) await cancelOrder(restaurant, order.id);
  }
  await store.dispose();
  await restaurant?.dispose();
  restaurant = null;
});

test("Priprema lists today's orders by ready time, checks items, marks an order ready and prints it", async ({ page }) => {
  // A pickup time must still be ahead; near midnight there is no "later today" left.
  test.skip(sarajevoMinutesNow() > 23 * 60 + 40, "no pickup time left today");
  const productName = uniqueName("E2E Priprema Sir");
  const store = await apiAs("store");
  const fresh = await createStoreWithoutPlan("RESTAURANT");
  restaurant = await request.newContext({ baseURL: API_URL, storageState: fresh.storageState });
  const product = await createProduct(store, { name: productName, unit: "kg", quantity: 10 });
  // Sent in the opposite order of their pickup times: the queue follows the time, not the sending.
  const later = await sendOrder(restaurant, product.id, 3, "23:55");
  sent.push({ id: later.id, accepted: false });
  const earlier = await sendOrder(restaurant, product.id, 2, "23:50");
  sent.push({ id: earlier.id, accepted: false });
  for (const order of sent) {
    await acceptOrder(store, order.id);
    order.accepted = true;
  }
  await store.dispose();

  await open(page, `/packing?order=${earlier.code}`);
  await expect(page.getByRole("heading", { level: 1, name: "Priprema" })).toBeVisible();
  const rows = page.getByTestId("preparation-row");
  const card = page.getByTestId("preparation-order");

  await test.step("Red po vremenu spremnosti", async () => {
    await expect(page.getByRole("tab", { name: /U pripremi/ })).toHaveAttribute("aria-selected", "true");
    const codes = await rows.allTextContents();
    const earlierIndex = codes.findIndex((text) => text.includes(`#${earlier.code}`));
    const laterIndex = codes.findIndex((text) => text.includes(`#${later.code}`));
    expect(earlierIndex).toBeGreaterThanOrEqual(0);
    expect(laterIndex).toBeGreaterThan(earlierIndex);
    const first = rows.filter({ hasText: `#${earlier.code}` });
    await expect(first).toContainText("23:50");
    await expect(first).toContainText("preuzimanje");
    await expect(first).toContainText("0 od 1 spremljeno");
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await expect(card.getByRole("link", { name: `Narudžba #${earlier.code}` })).toHaveAttribute("href", `/orders/${earlier.id}`);
    await expect(card.getByText("Preuzimanje", { exact: true })).toBeVisible();
    await expect(card.getByText("2 kg")).toBeVisible();
    await expectAccessible(page, "U pripremi");
  });

  await test.step("Kvadratići ostaju nakon osvježavanja; Spremno tek kad je sve označeno", async () => {
    const markReady = card.getByRole("button", { name: "Označi kao spremno" });
    await expect(markReady).toBeDisabled();
    const item = card.getByRole("checkbox", { name: `Spremljeno: ${productName}` });
    await item.check();
    await page.reload();
    await expect(page.getByTestId("preparation-order").getByRole("checkbox", { name: `Spremljeno: ${productName}` })).toBeChecked();
    await expect(markReady).toBeEnabled();
  });

  await test.step("Štampa: lista A4 bez navigacije aplikacije", async () => {
    // window.print would block the test: the print view is checked with the print media instead.
    await page.evaluate(() => {
      window.print = () => {};
    });
    await card.getByRole("button", { name: "Štampaj" }).click();
    await expectAccessible(page, "print menu");
    await page.getByRole("menuitem", { name: /Lista proizvoda/ }).click();
    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("banner")).toBeHidden();
    await expect(card).toBeHidden();
    const list = page.getByTestId("print-list");
    await expect(list).toBeVisible();
    await expect(list).toContainText("Lista za pripremu");
    await expect(list).toContainText(`#${earlier.code}`);
    await expect(list).toContainText("Pripremio/la");
    await page.emulateMedia({ media: "screen" });
  });

  await test.step("Označi kao spremno, pa vrati u pripremu", async () => {
    await card.getByRole("button", { name: "Označi kao spremno" }).click();
    await expect(toast(page, "Narudžba je označena kao spremna.")).toBeVisible();
    await page.getByRole("tab", { name: /Spremno/ }).click();
    const ready = rows.filter({ hasText: `#${earlier.code}` });
    await ready.click();
    await expect(ready).toContainText("1 od 1 spremljeno");
    await expect(card.getByText(/^Spremno u \d\d:\d\d$/)).toBeVisible();
    await card.getByRole("button", { name: "Vrati u pripremu" }).click();
    await expect(toast(page, "Narudžba je vraćena u pripremu.")).toBeVisible();
    await page.getByRole("tab", { name: /U pripremi/ }).click();
    await rows.filter({ hasText: `#${earlier.code}` }).click();
    // Back in preparation, every item starts checked.
    await expect(card.getByRole("checkbox", { name: `Spremljeno: ${productName}` })).toBeChecked();
  });
});
