import { expect, test } from "@playwright/test";
import { ACCOUNTS, PASSWORD, type SeededRole } from "../support/accounts.js";
import { submitLoginForm } from "../support/ui.js";

// The pages are loaded on demand (client/src/routes/lazyPages.ts). From the login form (no saved
// session, so nothing is cached) each role reaches its home page and opens another page from the
// sidebar: the lazy chunks load, the frame stays and no chunk error card appears.
const ROLES: { role: SeededRole; home: RegExp; link: string; url: RegExp }[] = [
  { role: "restaurant", home: /\/dashboard$/, link: "Pretraga", url: /\/search$/ },
  { role: "store", home: /\/dashboard$/, link: "Moji proizvodi", url: /\/my-products$/ },
  { role: "hq", home: /\/dashboard$/, link: "Poslovnice", url: /\/company\/branches$/ },
  { role: "admin", home: /\/admin$/, link: "Korisnici", url: /\/admin\/users$/ },
];

test.describe("lazily loaded pages", () => {
  test.skip(({ isMobile }) => isMobile, "Checked on desktop");

  for (const { role, home, link, url } of ROLES) {
    test(`the ${role} logs in, sees the home page and opens another page`, async ({ page }) => {
      await submitLoginForm(page, ACCOUNTS[role].email, PASSWORD);
      await expect(page).toHaveURL(home);
      await expect(page.getByRole("main")).toBeVisible();
      await expect(page.getByTestId("chunk-error")).toHaveCount(0);

      await page.getByRole("navigation").getByRole("link", { name: link, exact: true }).first().click();
      await expect(page).toHaveURL(url);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await expect(page.getByTestId("chunk-error")).toHaveCount(0);
      // The frame stayed: the header is still there.
      await expect(page.getByRole("banner")).toBeVisible();
    });
  }

  test("English loads on demand on the login page", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Dobrodošli nazad" })).toBeVisible();
    await page.getByRole("button", { name: /BS/ }).click();
    await page.getByRole("button", { name: /English/ }).click();
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  });
});
