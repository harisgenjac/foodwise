import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { storageState, uniqueName, type SeededRole } from "../support/accounts.js";
import { apiAs, cancelOrder, createProduct, sendOrder } from "../support/api.js";
import { open } from "../support/ui.js";

// The whole page, the shared frame (header, sidebar, footer) included, on one page per role and on
// the login page: no serious or critical axe violations (WCAG 2.1 A/AA rules). The store has an order
// waiting, so the sidebar's Narudžbe badge and the bell's unread badge are checked too; the order is
// cancelled again afterwards.
const PAGES: { role: SeededRole | null; url: string; name: string }[] = [
  { role: null, url: "/login", name: "login" },
  { role: "restaurant", url: "/dashboard", name: "restaurant home" },
  { role: "store", url: "/dashboard", name: "store home" },
  { role: "hq", url: "/dashboard", name: "company overview" },
  { role: "admin", url: "/admin", name: "admin overview" },
];

const seriousViolations = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .flatMap((violation) =>
      violation.nodes.map((node) => `${violation.id} ${node.target.join(" ")} ${node.html.slice(0, 160)}: ${node.failureSummary?.replace(/\s+/g, " ")}`),
    );
};

test.describe("the app frame", () => {
  test.skip(({ isMobile }) => isMobile, "Checked on desktop");

  for (const { role, url, name } of PAGES) {
    test.describe(() => {
      test.use({ storageState: role ? storageState(role) : { cookies: [], origins: [] } });

      test(`the ${name} page has no serious or critical accessibility violations`, async ({ page }) => {
        const storeApi = role === "store" ? await apiAs("store") : null;
        const restaurantApi = role === "store" ? await apiAs("restaurant") : null;
        let orderId: number | null = null;
        try {
          if (storeApi && restaurantApi) {
            const product = await createProduct(storeApi, { name: uniqueName("E2E Okvir") });
            orderId = (await sendOrder(restaurantApi, product.id, 1)).id;
          }
          await open(page, url);
          // The frame is on the page before axe runs: the footer's logo button, and in the app the
          // sidebar's language button.
          await expect(page.getByRole("button", { name: "Još vrijedi, na vrh stranice" })).toBeVisible();
          if (role) await expect(page.getByRole("button", { name: /^Jezik: .*Promijeni jezik$/ })).toBeVisible();
          if (role === "store") {
            await expect(page.getByRole("link", { name: /^Narudžbe, \d+ na čekanju$/ })).toBeVisible();
            await expect(page.getByRole("button", { name: /^Notifikacije, \d+ nepročitan/ })).toBeVisible();
          }
          expect(await seriousViolations(page)).toEqual([]);
        } finally {
          if (restaurantApi && orderId !== null) await cancelOrder(restaurantApi, orderId);
          await storeApi?.dispose();
          await restaurantApi?.dispose();
        }
      });
    });
  }
});
