import fs from "fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { storageState, type SeededRole } from "../support/accounts.js";
import { open } from "../support/ui.js";

// The Reports page (design/reports/): a store or restaurant requests a report for last month in the
// dialog, sees it generating at the top of "Zatraženi izvještaji", then "Spremno", and downloads a
// CSV with the report's columns. The job finishes in milliseconds, so the list's loads are held
// until the generating row was seen (the new row itself comes from the request's answer). Also:
// axe (WCAG A/AA) on the page, the open tooltip and the open dialog, and no horizontal scroll at
// 375 px with the tooltip and the dialog open. Desktop project only (375 px by viewport).

const CASES: { role: SeededRole; report: string; fileName: RegExp; columns: string[] }[] = [
  {
    role: "restaurant",
    report: "Izvještaj o kupovinama",
    fileName: /^kupovine-\d{4}-\d{2}-01-\d{4}-\d{2}-\d{2}\.csv$/,
    columns: ["Datum preuzimanja", "Narudžba", "Proizvod", "Kategorija", "Prodavnica", "Grad", "Količina", "Jedinica"],
  },
  {
    role: "store",
    report: "Izvještaj o prodaji",
    fileName: /^prodaja-\d{4}-\d{2}-01-\d{4}-\d{2}-\d{2}\.csv$/,
    columns: ["Datum preuzimanja", "Narudžba", "Proizvod", "Kategorija", "Restoran", "Grad", "Količina", "Jedinica"],
  },
];

const requestedList = (page: Page) => page.getByRole("table", { name: "Zatraženi izvještaji" });

const expectAccessible = async (page: Page, label: string) => {
  // The page's own content (the dialog and the tooltips render inside main); the header and the
  // sidebar are not part of this page.
  const results = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const failures = results.violations.flatMap((violation) =>
    violation.nodes.map((node) => `${violation.id} ${node.target.join(" ")}: ${node.failureSummary?.replace(/\s+/g, " ")}`),
  );
  expect(failures, label).toEqual([]);
};

const pageWidth = (page: Page) =>
  page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));

for (const { role, report, fileName, columns } of CASES) {
  test.describe(`${role} reports`, () => {
    test.use({ storageState: storageState(role) });
    test.skip(({ isMobile }) => isMobile, "Desktop project only");

    test(`requests "${report}" for last month, sees it generating, then ready, and downloads the CSV`, async ({ page }) => {
      // Holds the list's loads (not the first one) until the generating row was seen.
      let release!: () => void;
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      let hold = false;
      await page.route("**/api/reports/requests", async (route) => {
        if (route.request().method() === "GET" && hold) await released;
        await route.continue();
      });

      await open(page, "/reports");
      await expect(page.getByRole("heading", { level: 1, name: "Izvještaji" })).toBeVisible();
      await expect(page.getByRole("table", { name: "Dostupni izvještaji" })).toBeVisible();
      await page.waitForLoadState("networkidle");
      hold = true;

      await page.getByRole("button", { name: `Zatraži: ${report}` }).click();
      const dialog = page.getByRole("dialog", { name: "Zatraži izvještaj" });
      await expect(dialog.getByText(report)).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Prošli mjesec" })).toHaveAttribute("aria-pressed", "true");
      await dialog.getByRole("button", { name: "Zatraži izvještaj" }).click();
      await expect(dialog).toBeHidden();

      const newest = requestedList(page).getByRole("row").nth(1);
      await expect(newest.getByRole("cell").first()).toHaveText(report);
      await expect(newest.getByRole("progressbar", { name: `Napredak: ${report}` })).toBeVisible();
      await expect(newest.getByRole("button", { name: /^Preuzmi:/ })).toBeDisabled();

      release();
      await expect(newest.getByText("Spremno")).toBeVisible();
      const downloadButton = newest.getByRole("button", { name: /^Preuzmi:/ });
      await expect(downloadButton).toBeEnabled();

      const [download] = await Promise.all([page.waitForEvent("download"), downloadButton.click()]);
      expect(download.suggestedFilename()).toMatch(fileName);
      const text = fs.readFileSync((await download.path())!, "utf8").replace(/^﻿/, "");
      const header = text.split("\r\n")[0]!.split(";");
      expect(header.slice(0, columns.length)).toEqual(columns);
      // The totals row comes last, whatever last month held.
      expect(text.trimEnd().split("\r\n").at(-1)!.split(";")[0]).toBe("Ukupno");
    });
  });
}

test.describe("reports page accessibility and phones", () => {
  test.use({ storageState: storageState("restaurant") });
  test.skip(({ isMobile }) => isMobile, "Desktop project only");

  test("passes axe with the tooltip and the dialog open", async ({ page }) => {
    await open(page, "/reports");
    await expect(page.getByRole("table", { name: "Dostupni izvještaji" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expectAccessible(page, "page");

    const info = page.getByRole("button", { name: "Opis: Izvještaj o kupovinama" });
    await info.hover();
    const tooltip = page.getByRole("tooltip").filter({ hasText: "Kolone" }).first();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText("datum preuzimanja");
    await expectAccessible(page, "tooltip");

    await page.getByRole("button", { name: "Zatraži: Izvještaj o kupovinama" }).click();
    const dialog = page.getByRole("dialog", { name: "Zatraži izvještaj" });
    await dialog.getByRole("button", { name: "Prilagođeno" }).click();
    await expect(dialog.getByLabel("Od", { exact: true })).toBeVisible();
    await expectAccessible(page, "dialog");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Zatraži: Izvještaj o kupovinama" })).toBeFocused();
  });

  test("fits a 375 px screen with the tooltip and the dialog open", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await open(page, "/reports");
    await expect(page.getByRole("table", { name: "Dostupni izvještaji" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    let { scrollWidth, innerWidth } = await pageWidth(page);
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);

    await page.getByRole("button", { name: "Opis: Izvještaj o kupovinama" }).click();
    const tooltip = page.getByRole("tooltip").filter({ hasText: "Kolone" }).first();
    await expect(tooltip).toBeVisible();
    const box = (await tooltip.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    ({ scrollWidth, innerWidth } = await pageWidth(page));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Zatraži: Izvještaj o kupovinama" }).click();
    const dialog = page.getByRole("dialog", { name: "Zatraži izvještaj" });
    await expect(dialog).toBeVisible();
    const dialogBox = (await dialog.boundingBox())!;
    expect(dialogBox.width).toBeGreaterThanOrEqual(375 - 32);
    ({ scrollWidth, innerWidth } = await pageWidth(page));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });
});
