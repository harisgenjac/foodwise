import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { storageState } from "../support/accounts.js";
import { open } from "../support/ui.js";

// A store's Credits page (design/credits/): the hero shows this month's balance from
// GET /credits/me, the rules tooltip opens on hover and focus and closes on Escape, and the year
// select loads another year's history. Credits started in 2026, so for the year switch the summary
// is moved to January 2027 (only the answer the page reads, nothing on the server changes). Also axe
// (WCAG A/AA) on the page with the tooltip open, and no horizontal scroll at 375 px. Desktop project only.

interface Summary {
  total: number;
  used: number;
  available: number;
  periodStart: string;
}

const expectAccessible = async (page: Page, label: string) => {
  const results = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const failures = results.violations.flatMap((violation) =>
    violation.nodes.map((node) => `${violation.id} ${node.target.join(" ")}: ${node.failureSummary?.replace(/\s+/g, " ")}`),
  );
  expect(failures, label).toEqual([]);
};

test.describe("store credits page", () => {
  test.use({ storageState: storageState("store") });
  test.skip(({ isMobile }) => isMobile, "Desktop project only");

  test("shows this month's balance and the rules tooltip", async ({ page }) => {
    const summaryResponse = page.waitForResponse((response) => response.url().endsWith("/api/credits/me") && response.ok());
    await open(page, "/credits");
    const { credits } = (await (await summaryResponse).json()) as { credits: Summary };

    const hero = page.locator("section").filter({ has: page.getByRole("button", { name: "Pravila za kredite" }) });
    await expect(hero.getByTestId("credits-available")).toHaveText(String(credits.available));
    await expect(hero.getByTestId("credits-total")).toHaveText(`od ${credits.total} kredita`);
    await expect(hero.getByText(`${credits.used} potrošeno`, { exact: true })).toBeVisible();
    const percent = credits.total > 0 ? Math.round((credits.used / credits.total) * 100) : 0;
    await expect(hero.getByRole("progressbar")).toHaveAttribute("aria-valuenow", String(Math.min(100, percent)));
    await expect(page.getByRole("heading", { name: "Potrošnja po mjesecima" })).toBeVisible();
    await expect(page.getByTestId("month-column-12")).toBeVisible();

    const tooltip = page.getByRole("tooltip");
    const button = page.getByRole("button", { name: "Pravila za kredite" });
    await expect(tooltip).toBeHidden();
    await button.hover();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText("Neiskorišteni krediti ističu na kraju mjeseca i ne prenose se.");
    await expectAccessible(page, "tooltip open");

    await page.mouse.move(0, 0);
    await expect(tooltip).toBeHidden();
    await button.focus();
    await expect(tooltip).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tooltip).toBeHidden();
    await expectAccessible(page, "page");

    await page.setViewportSize({ width: 375, height: 800 });
    // Still focused after Escape: blur first, so the focus opens it again.
    await button.blur();
    await button.focus();
    await expect(tooltip).toBeVisible();
    const width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
    expect(width.scroll).toBeLessThanOrEqual(width.inner);
  });

  test("switches the year of the monthly usage", async ({ page }) => {
    await page.route("**/api/credits/me", async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { credits: Summary & { periodEnd: string } };
      body.credits.periodStart = "2027-01-01";
      body.credits.periodEnd = "2027-01-31";
      await route.fulfill({ response, json: body });
    });
    await open(page, "/credits");

    const select = page.getByRole("combobox", { name: "Godina" });
    await expect(select).toHaveValue("2027");
    await expect(page.getByText("Godina 2027")).toBeVisible();

    const history2026 = page.waitForResponse((response) => /\/api\/credits\/me\/history\?year=2026$/.test(response.url()) && response.ok());
    await select.selectOption("2026");
    await history2026;
    await expect(page.getByText("Godina 2026")).toBeVisible();
    await expect(page.getByTestId("month-column-12")).toHaveAttribute("title", /^decembar: /);
  });
});
