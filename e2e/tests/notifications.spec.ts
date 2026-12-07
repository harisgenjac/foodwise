import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { storageState, uniqueName } from "../support/accounts.js";
import { apiAs, cancelOrder, createProduct, sendOrder } from "../support/api.js";
import { open } from "../support/ui.js";

// The Notifications page's content (redesign): no serious or critical axe violations (WCAG 2.x A/AA rules),
// with an unread notification on it. A restaurant's order gives the store one; the order is
// cancelled again afterwards.
test.describe("notifications page", () => {
  test.use({ storageState: storageState("store") });
  test.skip(({ isMobile }) => isMobile, "Checked on desktop");

  test("has no serious or critical accessibility violations", async ({ page }) => {
    const storeApi = await apiAs("store");
    const restaurantApi = await apiAs("restaurant");
    const product = await createProduct(storeApi, { name: uniqueName("E2E Obavijest") });
    const order = await sendOrder(restaurantApi, product.id, 1);

    try {
      await open(page, "/notifications");
      await expect(page.getByRole("heading", { level: 1, name: "Notifikacije" })).toBeVisible();
      const unreadRow = page.locator('[data-testid="notification-row"][data-unread="true"]').first();
      await expect(unreadRow).toBeVisible();
      await expect(unreadRow.getByText("Novo")).toBeVisible();

      // The page content only: the frame (header, rail, footer) is shared by every page.
      const results = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const serious = results.violations
        .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
        .flatMap((violation) => violation.nodes.map((node) => `${violation.id} ${node.target.join(" ")} ${node.html.slice(0, 160)}: ${node.failureSummary?.replace(/\s+/g, " ")}`));
      expect(serious).toEqual([]);
    } finally {
      await cancelOrder(restaurantApi, order.id);
      await storeApi.dispose();
      await restaurantApi.dispose();
    }
  });
});
