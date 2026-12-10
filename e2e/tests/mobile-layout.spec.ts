import { expect, test, type Locator, type Page } from "@playwright/test";
import { runId, storageState, type SeededRole } from "../support/accounts.js";
import { apiAs, createDonation, createProduct, createStoreWithoutPlan, myId, requestSubscription, sendOrder } from "../support/api.js";
import { open } from "../support/ui.js";

// Phone width: every store and restaurant page fits the screen, with the bottom bar instead of the
// sidebar (docs/frontend.md, Routing and layout).
// 375 px by default; MOBILE_WIDTH=390 runs the same checks on a wider phone (docs/frontend.md, E2E tests).
const WIDTH = Number(process.env.MOBILE_WIDTH ?? 375);
test.use({ viewport: { width: WIDTH, height: 812 }, hasTouch: true });

// Only stores have Credits (restaurants pay no credits) and Pickups (restaurants follow My orders).
const STORE_PAGES = ["/dashboard", "/my-products", "/add-product", "/import-products", "/orders", "/packing", "/credits", "/pickups"];
const RESTAURANT_PAGES = ["/dashboard", "/search", "/stores", "/my-orders", "/cart"];
const SHARED_PAGES = ["/reports", "/my-profile", "/donate-food", "/donate-food/new", "/sponsor", "/notifications"];

const bottomBar = (page: Page) => page.getByRole("navigation", { name: "Glavna navigacija" });

const expectPhoneLayout = async (page: Page, path: string) => {
  await open(page, path);
  await page.waitForLoadState("networkidle");
  await expect(bottomBar(page), path).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Meni" }), path).toBeHidden();
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${path} is wider than the screen`).toBeLessThanOrEqual(innerWidth);
};

// iOS zooms into a focused field whose text is under 16 px; every visible text field on the page
// must be at least that large.
const expectNoSmallFieldText = async (page: Page, path: string) => {
  await open(page, path);
  await page.waitForLoadState("networkidle");
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")]
      .filter((field) => !["checkbox", "radio", "file", "hidden"].includes(field.type))
      .filter((field) => field.getBoundingClientRect().width > 0 && getComputedStyle(field).visibility !== "hidden")
      .filter((field) => parseFloat(getComputedStyle(field).fontSize) < 16)
      .map((field) => `${field.tagName.toLowerCase()} "${field.getAttribute("placeholder") ?? field.getAttribute("aria-label") ?? field.name}" ${getComputedStyle(field).fontSize}`),
  );
  expect(small, `${path}: fields under 16 px`).toEqual([]);
};

// Every visible button, link, tab and form field inside `scope` is at least 44 px high (a finger's
// tap target).
const expectTapTargets = async (scope: Locator, label: string) => {
  await expect(scope.first(), label).toBeVisible();
  const small = await scope.evaluateAll((roots) =>
    roots
      .flatMap((root) => {
        const selector = "button, a, [role=tab], select, input:not([type=checkbox]):not([type=radio])";
        return [root, ...root.querySelectorAll<HTMLElement>(selector)].filter((element) => element.matches(selector));
      })
      .filter((element) => element.getClientRects().length > 0)
      .filter((element) => element.getBoundingClientRect().height < 44)
      .map((element) => `${element.tagName.toLowerCase()} "${(element.textContent?.trim() || element.getAttribute("aria-label") || "").slice(0, 30)}" ${Math.round(element.getBoundingClientRect().height)} px`),
  );
  expect(small, `${label}: tap targets under 44 px`).toEqual([]);
};

// Stat cards (StatCard, on the headquarters' overview) sit two to a row on a phone; every label is
// shown whole (it wraps instead of ending in "…").
const expectStatLabelsWhole = async (page: Page) => {
  await open(page, "/dashboard");
  const labels = page.getByTestId("stat-label");
  await expect(labels.first()).toBeVisible();
  const cut = await labels.evaluateAll((all) =>
    all.filter((label) => label.scrollWidth > label.clientWidth || getComputedStyle(label).textOverflow === "ellipsis").map((label) => label.textContent),
  );
  expect(cut, "stat labels cut off").toEqual([]);
};

// The search stays on screen and the other filters are in the FilterDrawer, full width on a phone,
// with 44 px pills; a pill counts on the Filters button and Očisti takes every filter away.
const expectFilterDrawer = async (page: Page, path: string, search: string, pill: string) => {
  await open(page, path);
  await page.waitForLoadState("networkidle");
  await expect(page.getByPlaceholder(search), path).toBeVisible();
  const button = page.getByRole("button", { name: /^Filteri/ });
  await expect(button, path).toHaveAttribute("aria-expanded", "false");

  await button.click();
  const drawer = page.getByRole("dialog", { name: "Filteri" });
  await expect(drawer, path).toBeVisible();
  expect(Math.round((await drawer.boundingBox())!.width), path).toBe(WIDTH);
  await expectTapTargets(drawer, path);
  await drawer.getByRole("button", { name: pill, exact: true }).click();
  await expect(drawer.getByRole("button", { name: pill, exact: true }), path).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(WIDTH);

  await drawer.getByRole("button", { name: "Očisti" }).click();
  await drawer.getByRole("button", { name: "Zatvori", exact: true }).click();
  await expect(drawer, path).toBeHidden();
  await expect(button, path).toHaveAccessibleName(/^Filteri$/);
};

let productId: number;
let orderId: number;
let storeId: number;
let restaurantId: number;
const donationIds: Partial<Record<SeededRole, number>> = {};

test.beforeAll(async () => {
  const storeApi = await apiAs("store");
  const restaurantApi = await apiAs("restaurant");
  productId = (await createProduct(storeApi, { name: `E2E Mobilni ${runId()}` })).id;
  storeId = await myId(storeApi);
  restaurantId = await myId(restaurantApi);
  orderId = (await sendOrder(restaurantApi, productId, 1)).id;
  donationIds.store = (await createDonation(storeApi, `E2E Mobilna donacija ${runId()}`)).id;
  donationIds.restaurant = (await createDonation(restaurantApi, `E2E Mobilni obrok ${runId()}`)).id;
  await storeApi.dispose();
  await restaurantApi.dispose();
});

test.describe("store", () => {
  test.use({ storageState: storageState("store") });

  test("every page fits a phone screen", async ({ page }) => {
    // About 20 pages, each waiting for its requests to finish: longer than the default 30 s on WebKit.
    test.slow();
    const details = [`/products/${productId}`, `/edit-product/${productId}`, `/orders/${orderId}`, `/donate-food/${donationIds.store}/edit`];
    for (const path of [...STORE_PAGES, ...SHARED_PAGES, ...details]) await expectPhoneLayout(page, path);
  });

  test("My products keeps the search and puts the other filters in the full-width panel", async ({ page }) => {
    await expectFilterDrawer(page, "/my-products", "Pretraga po nazivu proizvoda", "Mliječni proizvodi");
  });

  test("tabs, chips, report presets and footer links are 44 px", async ({ page }) => {
    await open(page, "/dashboard");
    await expectTapTargets(page.getByRole("contentinfo"), "footer");

    // The two Predaja tabs share one row; the filter chips are 44 px and the code box is full width.
    await open(page, "/pickups");
    const tabs = page.getByRole("tablist").getByRole("tab");
    await expect(tabs).toHaveCount(2);
    const tops = await tabs.evaluateAll((all) => all.map((tab) => Math.round(tab.getBoundingClientRect().top)));
    expect(new Set(tops).size, "Predaja tabs on one row").toBe(1);
    await expectTapTargets(page.getByRole("tablist"), "/pickups tabs");
    await expectTapTargets(page.getByRole("group", { name: "Ko dolazi" }).getByRole("button"), "/pickups filter chips");
    const code = await page.getByRole("textbox", { name: "Kod narudžbe" }).boundingBox();
    const viewport = page.viewportSize()!;
    expect(code!.width, "code input full width").toBeGreaterThan(viewport.width - 80);

    // The report presets are in the request dialog, with its other buttons.
    await open(page, "/reports");
    await page.getByRole("button", { name: /^Zatraži: / }).first().click();
    await expectTapTargets(page.getByRole("dialog").getByRole("button"), "/reports dialog buttons");
    await page.keyboard.press("Escape");
    await open(page, "/credits");
    await expectTapTargets(page.getByRole("combobox", { name: "Godina" }), "/credits year select");
    await open(page, "/add-product");
    for (const name of ["Danas", "Sutra"]) {
      await expectTapTargets(page.getByRole("button", { name, exact: true }), `/add-product ${name}`);
    }
  });

  test("Add product keeps the templates in one picker and the form on the first screen", async ({ page }) => {
    // Six templates, the number the review saw push the form to the third screen (saved by name,
    // so a rerun updates them).
    const storeApi = await apiAs("store");
    for (let i = 1; i <= 6; i++) {
      const saved = await storeApi.post("/api/product-templates", {
        data: { name: `E2E Predložak ${i}`, category: "Dairy", unit: "kg", original_price: "2.00", discounted_price: "1.00", quantity: "10", shelf_life_days: 2 },
      });
      expect(saved.ok()).toBe(true);
    }
    await storeApi.dispose();

    await open(page, "/add-product");
    const picker = page.getByTestId("template-picker");
    await expect(picker).toBeEnabled();
    await expect(picker).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("option", { name: /^E2E Predložak 1/ })).toBeHidden();
    await expect(page.getByLabel("Naziv proizvoda")).toBeInViewport();
    await expectTapTargets(picker, "templates row");

    await picker.click();
    const panel = page.getByTestId("template-panel");
    const template = panel.getByRole("option", { name: /^E2E Predložak 3/ });
    await expect(template).toBeVisible();
    await expectTapTargets(panel.getByRole("button"), "templates list");
    const panelBox = (await panel.boundingBox())!;
    expect(panelBox.x).toBeGreaterThanOrEqual(0);
    expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(WIDTH);

    // Picking one fills the form, closes the list and names the template on the button.
    await template.click();
    await expect(page.getByLabel("Naziv proizvoda")).toHaveValue("E2E Predložak 3");
    await expect(picker).toHaveAttribute("aria-expanded", "false");
    await expect(panel).toBeHidden();
    await expect(picker).toContainText("E2E Predložak 3");
  });

  test("form fields use at least 16 px text on My profile, Add product and New donation", async ({ page }) => {
    for (const path of ["/my-profile", "/add-product", "/donate-food/new"]) await expectNoSmallFieldText(page, path);
  });

  test("the notification panel fits the screen and closes on Escape", async ({ page }) => {
    await open(page, "/dashboard");
    await page.getByRole("button", { name: "Notifikacije" }).click();
    const panel = page.getByTestId("notifications-panel");
    await expect(panel).toBeVisible();
    const box = (await panel.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(WIDTH);
    expect(box.y + box.height).toBeLessThanOrEqual(812);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(WIDTH);
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  });
});

// Dialogs on a short phone (iPhone SE, 667 px): the title and the buttons are on screen as soon as
// the dialog opens, only the dialog body scrolls, and the page behind stays still.
test.describe("dialogs on a short phone (667 px)", () => {
  test.use({ viewport: { width: WIDTH, height: 667 } });

  const expectButtonsOnScreen = async (page: Page, dialog: Locator, buttons: string[]) => {
    const scrollBefore = await page.evaluate(() => window.scrollY);
    for (const name of buttons) {
      await expect(dialog.getByRole("button", { name, exact: true }), name).toBeInViewport({ ratio: 1 });
    }
    // The dialog fits the screen and the page underneath is locked, not scrolled.
    const box = (await dialog.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(667);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("hidden");
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
  };

  test.describe("restaurant", () => {
    test.use({ storageState: storageState("restaurant") });

    test("the add-to-cart dialog shows its buttons, and Back closes it on the same page", async ({ page }) => {
      // The home page's + opens it (the product page adds the amount from its hero instead).
      await open(page, "/dashboard");
      const offer = page.getByTestId("home-offer").first();
      await offer.scrollIntoViewIfNeeded();
      const name = (await offer.getByRole("heading", { level: 4 }).textContent())!;
      await offer.getByRole("button", { name: `Dodaj u korpu: ${name}` }).click();
      const dialog = page.getByRole("dialog", { name: "Dodaj u korpu" });
      await expectButtonsOnScreen(page, dialog, ["Odustani", "Dodaj u korpu"]);

      // The Android back button: the dialog closes and the page stays.
      await page.goBack();
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL(/\/dashboard$/);
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe("hidden");
    });
  });

  test.describe("store without a plan", () => {
    // A fresh store each run, so the plans are offered right away (the seeded store has one).
    test.use({
      storageState: async ({}, use) => {
        await use((await createStoreWithoutPlan()).storageState);
      },
    });

    test("the subscribe dialog shows its buttons", async ({ page }) => {
      await open(page, "/my-profile#subscription");
      await page.getByTestId("plan-options").getByRole("button", { name: /^Standard/ }).click();
      await page.getByRole("button", { name: "Sačuvaj izmjene" }).last().click();
      await expectButtonsOnScreen(page, page.getByRole("dialog", { name: "Pretplata: Standard" }), ["Odustani", "Pošalji zahtjev"]);
    });
  });

  test.describe("admin", () => {
    test.use({ storageState: storageState("admin") });

    test("the confirm dialog with a reason shows its buttons", async ({ page }) => {
      await open(page, `/admin/users/${restaurantId}`);
      await page.getByRole("button", { name: "Blokiraj nalog" }).click();
      const dialog = page.getByRole("dialog", { name: "Blokirati nalog?" });
      await dialog.getByLabel("Razlog").focus();
      await expectButtonsOnScreen(page, dialog, ["Odustani", "Blokiraj"]);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    });

    test("the edit profile dialog scrolls to its last field, with the buttons in view", async ({ page }) => {
      await open(page, `/admin/users/${storeId}`);
      await page.getByRole("button", { name: "Uredi profil" }).click();
      const dialog = page.getByRole("dialog", { name: "Uredi profil korisnika" });
      await expectButtonsOnScreen(page, dialog, ["Odustani", "Sačuvaj profil"]);

      // Taller than the screen: the body scrolls inside the dialog.
      const body = dialog.getByTestId("modal-body");
      const { scrollHeight, clientHeight } = await body.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
      expect(scrollHeight).toBeGreaterThan(clientHeight);
      const lastField = dialog.getByLabel("Opis");
      await expect(lastField).not.toBeInViewport();
      await body.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
      await expect(lastField).toBeInViewport({ ratio: 1 });
      await expect(dialog.getByRole("button", { name: "Sačuvaj profil" })).toBeInViewport({ ratio: 1 });
      await expect(dialog.getByRole("heading", { name: "Uredi profil korisnika" })).toBeInViewport({ ratio: 1 });
    });
  });
});

// No page wider than the screen, and every button and link of every card fully on screen (no
// sideways scrolling). Lists show cards below md, not their table.
const expectPhonePage = async (page: Page, path: string, { cards = false } = {}) => {
  await open(page, path);
  await page.waitForLoadState("networkidle");
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${path} is wider than the screen`).toBeLessThanOrEqual(innerWidth);
  if (!cards) return;
  await expect(page.getByTestId("data-card").first(), path).toBeVisible();
  for (const table of await page.getByRole("table").all()) await expect(table, path).toBeHidden();
  const outside = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-testid="data-card"] :is(button, a)')]
      .filter((element) => element.getClientRects().length > 0)
      .map((element) => ({ text: element.textContent?.trim(), box: element.getBoundingClientRect() }))
      .filter(({ box }) => box.left < 0 || box.right > window.innerWidth)
      .map(({ text, box }) => `${text} (${Math.round(box.left)}..${Math.round(box.right)})`),
  );
  expect(outside, `${path}: card actions off screen`).toEqual([]);
};

// The admin's lists are cards below md: nothing wider than the screen, and every row action
// (approve, reject, remove, cancel, end) reachable without scrolling sideways.
test.describe("admin", () => {
  test.use({ storageState: storageState("admin") });
  let businessName: string;
  let announcementId: number;
  let companyId: number;

  test.beforeAll(async () => {
    const account = await createStoreWithoutPlan();
    businessName = account.businessName;
    await requestSubscription(account.storageState);
    const admin = await apiAs("admin");
    // An active announcement, so the list has its End action; ended again after these tests.
    const created = await admin.post("/api/admin/announcements", {
      data: { audience: "STORE", title_bs: `E2E Mobilno obavještenje ${runId()}`, body_bs: "Provjera kartica na telefonu." },
    });
    announcementId = (await created.json()).announcement.id;
    const { companies } = await (await admin.get("/api/admin/companies", { params: { q: "E2E Lanac" } })).json();
    companyId = companies[0].id;
    await admin.dispose();
  });

  test.afterAll(async () => {
    const admin = await apiAs("admin");
    await admin.post(`/api/admin/announcements/${announcementId}/end`);
    await admin.dispose();
  });

  test("every admin list shows cards with all row actions on a phone screen", async ({ page }) => {
    for (const path of [
      "/admin/users",
      "/admin/products",
      "/admin/donations",
      "/admin/orders",
      "/admin/actions",
      "/admin/announcements",
      "/admin/companies",
      "/admin/credits",
      "/admin/credit-requests",
    ]) {
      await expectPhonePage(page, path, { cards: true });
    }
    await expect(page.getByRole("combobox", { name: "Sortiraj po" })).toHaveCount(0);
    await open(page, "/admin/credits");
    await expect(page.getByRole("combobox", { name: "Sortiraj po" })).toBeVisible();
  });

  test("pagination fits one row with 44 px buttons", async ({ page }) => {
    // More than one page of 20 users: the seed has fewer, so add accounts (the list shows them all).
    const admin = await apiAs("admin");
    for (let i = 0; i < 21; i++) {
      const created = await admin.post("/api/admin/users", {
        data: { role: "RESTAURANT", email: `e2e-page-${runId()}-${i}@josvrijedi.test`, password: "Privremena-123" },
      });
      expect(created.ok()).toBe(true);
    }
    await admin.dispose();
    await open(page, "/admin/users");
    const pagination = page.getByRole("navigation", { name: "Stranice" });
    await expect(pagination).toBeVisible();
    await expectTapTargets(pagination, "pagination");
    const buttons = pagination.getByRole("button").filter({ visible: true });
    const tops = await buttons.evaluateAll((all) => all.map((button) => Math.round(button.getBoundingClientRect().top)));
    expect(new Set(tops).size, "pagination buttons on one row").toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(WIDTH);
  });

  test("the admin's other pages fit a phone screen", async ({ page }) => {
    for (const path of ["/admin", "/admin/users/new", "/admin/companies/new", `/admin/users/${storeId}`, `/admin/companies/${companyId}`]) {
      await expectPhonePage(page, path);
    }
    // The branch list on a company and its deactivate buttons.
    const deactivate = page.getByRole("button", { name: "Deaktiviraj", exact: true }).first();
    await deactivate.scrollIntoViewIfNeeded();
    await expect(deactivate).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollX)).toBe(0);
  });

  test("the remove, cancel and end actions are full-width buttons on the cards", async ({ page }) => {
    for (const [path, name] of [
      ["/admin/products", "Ukloni"],
      ["/admin/donations", "Ukloni"],
      ["/admin/orders", "Otkaži"],
      ["/admin/announcements", "Završi"],
    ] as const) {
      await open(page, path);
      const button = page.getByTestId("data-card").getByRole("button", { name, exact: true }).first();
      await button.scrollIntoViewIfNeeded();
      await expect(button, path).toBeInViewport({ ratio: 1 });
      expect((await button.boundingBox())!.height, path).toBeGreaterThanOrEqual(44);
    }
  });

  test("a pending request's approve and reject buttons are on screen without sideways scrolling", async ({ page }) => {
    await open(page, "/admin/credit-requests?status=PENDING");
    const card = page.getByTestId("data-card").filter({ hasText: businessName });
    for (const name of ["Odobri", "Odbij"]) {
      const button = card.getByRole("button", { name, exact: true });
      await button.scrollIntoViewIfNeeded();
      await expect(button, name).toBeInViewport({ ratio: 1 });
      const box = (await button.boundingBox())!;
      expect(box.x, name).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, name).toBeLessThanOrEqual(WIDTH);
      expect(box.height, name).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => window.scrollX)).toBe(0);
    await card.getByRole("button", { name: "Odobri", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Odobriti zahtjev?" })).toBeVisible();
  });
});

// The company headquarters' pages: the branch tables are cards below md.
test.describe("company headquarters", () => {
  test.use({ storageState: storageState("hq") });
  let branchId: number;

  test.beforeAll(async () => {
    const hq = await apiAs("hq");
    const { branches } = await (await hq.get("/api/company/branches")).json();
    branchId = branches[0].id;
    await hq.dispose();
  });

  test("the overview and credits show cards with all actions on a phone screen", async ({ page }) => {
    for (const path of ["/dashboard", "/company/credits"]) {
      await expectPhonePage(page, path, { cards: true });
    }
    // Choose plan and Add credits on the branch card.
    await open(page, "/company/credits");
    const card = page.getByTestId("data-card").first();
    for (const name of ["Izaberi paket", "Dodaj kredite"]) {
      const button = card.getByRole("button", { name, exact: true });
      await button.scrollIntoViewIfNeeded();
      await expect(button, name).toBeInViewport({ ratio: 1 });
      expect((await button.boundingBox())!.height, name).toBeGreaterThanOrEqual(44);
    }
  });

  test("the overview's stat labels are not cut", async ({ page }) => {
    await expectStatLabelsWhole(page);
  });

  test("the headquarters' other pages fit a phone screen", async ({ page }) => {
    for (const path of ["/company/branches", `/company/branches/${branchId}`, "/company/reports", "/company/profile", "/my-profile", "/notifications"]) {
      await expectPhonePage(page, path);
    }
  });
});

test.describe("restaurant", () => {
  test.use({ storageState: storageState("restaurant") });

  test("every page fits a phone screen", async ({ page }) => {
    const details = [`/stores/${storeId}`, `/products/${productId}`, `/orders/${orderId}`, `/donate-food/${donationIds.restaurant}/edit`];
    for (const path of [...RESTAURANT_PAGES, ...SHARED_PAGES, ...details]) await expectPhoneLayout(page, path);
  });

  test("More opens the drawer with My profile and the language at its bottom, on screen and 44 px", async ({ page }) => {
    await open(page, "/dashboard");
    await bottomBar(page).getByRole("button", { name: "Više" }).click();
    const drawer = page.getByRole("dialog", { name: "Meni" });
    const account = drawer.getByTestId("sidebar-account");
    await expect(account).toBeInViewport({ ratio: 1 });
    await expect(account.getByRole("link", { name: "Moj profil" })).toBeVisible();
    await expect(account.getByRole("button", { name: "Jezik: Bosanski" })).toBeVisible();
    await expectTapTargets(account, "drawer account block");
    // The language menu opens above its button, inside the screen.
    await account.getByRole("button", { name: "Jezik: Bosanski" }).click();
    await expect(account.getByTestId("language-menu")).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
  });

  test("Search opens its filters as a full-width panel with 44 px targets, and nothing scrolls sideways", async ({ page }) => {
    await expectPhoneLayout(page, "/search");
    await expect(page.getByPlaceholder("Pretraga po nazivu proizvoda")).toBeVisible();
    await page.getByRole("button", { name: /^Filteri/ }).click();
    const drawer = page.getByRole("dialog", { name: "Filteri" });
    await expect(drawer).toBeVisible();
    expect(Math.round((await drawer.boundingBox())!.width)).toBe(WIDTH);
    await expectTapTargets(drawer, "search filters");
    await drawer.getByRole("button", { name: "Danas" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(WIDTH);
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(page.getByTestId("active-filter").filter({ hasText: "Ističe danas" })).toBeVisible();
  });

  test("the home page shows a full-screen hero without the chef, the stats in one row, sliders that scroll inside themselves, How it works in one row, and nothing scrolls the page sideways", async ({ page }) => {
    await expectPhoneLayout(page, "/dashboard");
    // The header has the search instead of the menu button and the logo ("Više" opens the drawer).
    await expect(page.getByRole("searchbox", { name: "Pretraži proizvode ili prodavnice" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Otvori meni" })).toBeHidden();

    const hero = page.getByTestId("home-hero");
    await expect(hero.getByRole("heading", { level: 1, name: "Još vrijedi" })).toBeVisible();
    await expect(hero.getByRole("img", { name: "Kuhar drži papirnu kesu punu povrća" })).toBeHidden();
    await expect(hero.getByTestId("home-bubble")).toBeHidden();
    // The two actions side by side, in equal columns.
    const shop = (await hero.getByRole("link", { name: "Kupi sada" }).boundingBox())!;
    const track = (await hero.getByRole("button", { name: "Prati dostavu" }).boundingBox())!;
    expect(Math.round(track.y)).toBe(Math.round(shop.y));
    expect(Math.abs(track.width - shop.width)).toBeLessThan(2);
    // The hero fills the first view: it ends where the bottom bar starts (the demo banner aside).
    const heroBox = (await hero.boundingBox())!;
    const barTop = (await bottomBar(page).boundingBox())!.y;
    expect(heroBox.height).toBeGreaterThanOrEqual(barTop - 64 - 1);

    // The three stats in one row, without info buttons, the last one in KM.
    const stats = page.getByRole("group", { name: "Vaš uticaj" });
    const values = stats.getByTestId("home-stat-compact");
    await expect(values).toHaveCount(3);
    await expect(values.last()).toHaveText(/KM$/);
    const boxes = await values.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON() as DOMRect));
    expect(boxes[1]!.top).toBe(boxes[0]!.top);
    expect(boxes[2]!.left).toBeGreaterThan(boxes[1]!.right);
    expect(boxes[2]!.right).toBeLessThanOrEqual(WIDTH);
    await expect(stats.getByRole("button", { name: "Kako se računa ušteda" })).toBeHidden();

    // The store slider is wider than the screen, scrolls inside itself, and shows its arrows: next at
    // the start, previous only once it has moved.
    const slider = page.getByRole("region", { name: "Prodavnice u blizini" });
    const storeTrack = slider.getByTestId("store-slider-track");
    await expect(slider.getByTestId("store-card").first()).toBeVisible();
    // Logos without a card, the name on one line no wider than the logo.
    const name = slider.getByTestId("store-card-name").first();
    expect(Math.round((await name.boundingBox())!.width)).toBeLessThanOrEqual(64);
    expect(await name.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe("nowrap");
    expect(await slider.getByTestId("store-card").first().evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe("0px");
    const { scrollWidth, clientWidth } = await storeTrack.evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
    expect(scrollWidth).toBeGreaterThan(clientWidth);
    await expect(slider.getByRole("button", { name: "Sljedeće prodavnice" })).toBeVisible();
    await expect(slider.getByRole("button", { name: "Prethodne prodavnice" })).toBeHidden();
    await storeTrack.scrollIntoViewIfNeeded();
    await storeTrack.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
    await expect(slider.getByTestId("store-card").last()).toBeInViewport({ ratio: 1 });
    await expect(slider.getByRole("button", { name: "Prethodne prodavnice" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(WIDTH);
    expect(await page.evaluate(() => window.scrollX)).toBe(0);

    // Each store's offers are one row of 200 px cards that scrolls sideways, without arrows.
    // The store line: the logo and name on the left, "Sve (N)" on the right of the same line.
    const storeRow = page.getByTestId("home-store-row").first();
    await storeRow.scrollIntoViewIfNeeded();
    const all = (await storeRow.getByRole("link", { name: /^Sve ponude/ }).boundingBox())!;
    const heading = (await storeRow.getByRole("heading", { level: 3 }).boundingBox())!;
    expect(all.x).toBeGreaterThan(heading.x + heading.width - 1);
    expect(all.y).toBeLessThan(heading.y + heading.height + 20);
    expect(Math.round(all.x + all.width)).toBeGreaterThan(WIDTH - 40);
    const row = storeRow.getByRole("region", { name: / – ponude$/ });
    const offers = row.getByTestId("home-offer");
    await offers.first().scrollIntoViewIfNeeded();
    expect(Math.round((await offers.first().boundingBox())!.width)).toBe(200);
    await expect(page.getByRole("button", { name: /^Sljedeće ponude/ })).toHaveCount(0);
    if ((await offers.count()) > 1) {
      const one = (await offers.nth(0).boundingBox())!;
      const two = (await offers.nth(1).boundingBox())!;
      expect(Math.round(two.y)).toBe(Math.round(one.y));
      expect(two.x).toBeGreaterThan(one.x + one.width - 1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(WIDTH);

    // The donation band's two buttons side by side.
    const donate = page.getByTestId("home-donate");
    const give = (await donate.getByRole("link", { name: "Doniraj hranu" }).boundingBox())!;
    const sponsor = (await donate.getByRole("link", { name: "Budi sponzor" }).boundingBox())!;
    expect(Math.round(sponsor.y)).toBe(Math.round(give.y));
    expect(sponsor.x).toBeGreaterThan(give.x + give.width - 1);

    // How it works: the three steps in one row with one sentence under it, the section about 370 px high.
    const how = page.getByRole("region", { name: "Od police do vaše kuhinje" });
    const steps = how.getByRole("listitem");
    await how.scrollIntoViewIfNeeded();
    const stepBoxes = await Promise.all([0, 1, 2].map(async (i) => (await steps.nth(i).boundingBox())!));
    expect(Math.round(stepBoxes[1]!.y)).toBe(Math.round(stepBoxes[0]!.y));
    expect(Math.round(stepBoxes[2]!.y)).toBe(Math.round(stepBoxes[0]!.y));
    expect(stepBoxes[2]!.x + stepBoxes[2]!.width).toBeLessThanOrEqual(WIDTH);
    await expect(how.getByTestId("how-it-works-summary")).toBeInViewport();
    expect((await how.boundingBox())!.height).toBeLessThan(430);
    const footer = page.getByRole("contentinfo");
    await footer.scrollIntoViewIfNeeded();
    const logo = (await footer.getByRole("button", { name: "Na vrh stranice" }).boundingBox())!;
    const info = (await footer.getByRole("navigation", { name: "Informacije", exact: true }).boundingBox())!;
    expect(info.y).toBeGreaterThan(logo.y + logo.height - 1);
    await expect(footer.getByRole("navigation", { name: "Pravne informacije" })).toBeHidden();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const copyright = (await footer.getByTestId("footer-copyright-phone").boundingBox())!;
    expect(copyright.y + copyright.height).toBeLessThanOrEqual((await bottomBar(page).boundingBox())!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(WIDTH);
    expect(await page.evaluate(() => window.scrollX)).toBe(0);
  });

  test("the order tabs are 44 px", async ({ page }) => {
    await open(page, "/my-orders");
    await expectTapTargets(page.getByRole("tablist"), "/my-orders tabs");
  });

  test("the meal donation form uses at least 16 px text", async ({ page }) => {
    // A restaurant's form starts on meals, with the allergen and serving fields.
    await expectNoSmallFieldText(page, "/donate-food/new");
  });

  test("More opens the menu drawer and Escape closes it", async ({ page }) => {
    await open(page, "/dashboard");
    await bottomBar(page).getByRole("button", { name: "Više" }).click();
    const drawer = page.getByRole("dialog", { name: "Meni" });
    await expect(drawer.getByRole("link", { name: "Prodavnice" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
  });
});
