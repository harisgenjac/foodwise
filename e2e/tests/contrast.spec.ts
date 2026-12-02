import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { API_URL, runId, storageState, type SeededRole } from "../support/accounts.js";
import { apiAs, createDonation, createProduct, myId } from "../support/api.js";
import { emptyCart, open } from "../support/ui.js";

const STORE_PAGE = "/stores/:store";
const PRODUCT_PAGE = "/products/:product";
const CART_PAGE = "/cart";
const DONATIONS_PAGE = "/donate-food";

// WCAG AA colour contrast (axe's color-contrast rule: 4.5:1 for text, 3:1 for large text) on the
// main page of each role, on desktop. The page is checked once its data has loaded.
// `tab`: a tab to open first (by its name). `toggles`: buttons that open more of the page, each
// opened in turn and checked again.
const PAGES: { role: SeededRole; url: string; name: string; tab?: string; toggles?: string[] }[] = [
  { role: "restaurant", url: "/dashboard", name: "restaurant home" },
  { role: "restaurant", url: "/search", name: "search" },
  { role: "restaurant", url: "/stores", name: "store list" },
  // The seeded store's page (STORE_PAGE is replaced by its id).
  { role: "restaurant", url: STORE_PAGE, name: "store page" },
  // A new product of the seeded store (PRODUCT_PAGE is replaced by its id): the dark hero and both panels.
  { role: "restaurant", url: PRODUCT_PAGE, name: "product", toggles: ["Detalji proizvoda", "O prodavnici"] },
  // The cart with a new product of the seeded store (emptied again afterwards).
  { role: "restaurant", url: CART_PAGE, name: "cart" },
  { role: "restaurant", url: "/my-orders", name: "my orders (Active)" },
  { role: "restaurant", url: "/my-orders", name: "my orders (History)", tab: "Historija" },
  { role: "store", url: "/dashboard", name: "store home" },
  { role: "store", url: "/my-profile", name: "store profile" },
  { role: "restaurant", url: "/my-profile", name: "restaurant profile" },
  { role: "store", url: "/my-products", name: "store products" },
  { role: "store", url: "/orders", name: "store orders" },
  { role: "restaurant", url: "/reports", name: "restaurant reports" },
  { role: "store", url: "/reports", name: "store reports" },
  // With a new donation of the restaurant, so a card is checked too.
  { role: "restaurant", url: DONATIONS_PAGE, name: "donations", toggles: ["Filteri"] },
  { role: "restaurant", url: "/donate-food/new", name: "new donation" },
  { role: "admin", url: "/admin", name: "admin overview" },
];

const checkContrast = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
  // Every failing element with its colours and ratio, so a failure says what to fix.
  const failures = results.violations.flatMap((violation) =>
    violation.nodes.map((node) => `${node.target.join(" ")}: ${node.failureSummary?.replace(/\s+/g, " ")}`),
  );
  expect(failures).toEqual([]);
  // Checked elements (passes) and the ones axe could not decide (e.g. text over an image).
  return { passes: results.passes.flatMap((rule) => rule.nodes).length, incomplete: results.incomplete.flatMap((rule) => rule.nodes).length };
};

for (const { role, url, name, tab, toggles = [] } of PAGES) {
  test.describe(() => {
    test.use({ storageState: storageState(role) });
    test.skip(({ isMobile }) => isMobile, "Checked on desktop");

    test(`the ${name} page meets WCAG AA colour contrast`, async ({ page }, testInfo) => {
      if (url === STORE_PAGE) {
        const storeApi = await apiAs("store");
        await open(page, `/stores/${await myId(storeApi)}`);
        await storeApi.dispose();
      } else if (url === PRODUCT_PAGE) {
        const storeApi = await apiAs("store");
        const product = await createProduct(storeApi, { name: `E2E Kontrast ${runId()}` });
        await storeApi.dispose();
        await open(page, `/products/${product.id}`);
      } else if (url === CART_PAGE) {
        const storeApi = await apiAs("store");
        const product = await createProduct(storeApi, { name: `E2E Kontrast korpa ${runId()}` });
        await storeApi.dispose();
        await emptyCart(page);
        expect((await page.request.put(`${API_URL}/api/cart/items/${product.id}`, { data: { quantity: 1 } })).ok()).toBe(true);
        await open(page, url);
      } else if (url === DONATIONS_PAGE) {
        const restaurantApi = await apiAs("restaurant");
        await createDonation(restaurantApi, `E2E Kontrast donacija ${runId()}`);
        await restaurantApi.dispose();
        await open(page, url);
      } else {
        await open(page, url);
      }
      await expect(page.getByRole("main").getByRole("heading", { level: 1 }).first()).toBeVisible();
      if (tab) await page.getByRole("tab", { name: new RegExp(tab) }).click();
      // Wait for the requests to finish and the spinners and placeholders to go.
      await page.waitForLoadState("networkidle");
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      const counts = await checkContrast(page);
      testInfo.annotations.push({ type: "axe color-contrast", description: `${counts.passes} passed, ${counts.incomplete} to review` });
      for (const toggle of toggles) {
        const button = page.getByRole("button", { name: toggle });
        await button.click();
        await expect(button).toHaveAttribute("aria-expanded", "true");
        await checkContrast(page);
      }
      if (url === CART_PAGE) await emptyCart(page);
    });
  });
}
