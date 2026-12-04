import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreditsPage from "./CreditsPage.js";
import { CreditsProvider } from "../context/CreditsContext.js";
import { makeCreditSummary, makeUser, renderWithProviders, t } from "../test/utils.js";
import type { CreditHistory, CreditSummary } from "../types/index.js";

// The page's current month is March 2030: January had a plan (past, its rest expired), February
// had none, March has one, April and later are in the future.
const historyFor = (year: number): CreditHistory => ({
  year,
  months: Array.from({ length: 12 }, (_, index) => ({
    month: `${year}-${String(index + 1).padStart(2, "0")}-01`,
    hasSubscription: index === 0 || index === 2,
    total: index === 0 || index === 2 ? 50 : 0,
    used: index === 0 ? 20 : index === 2 ? 10 : 0,
  })),
  categories: [
    { category: "Fish", used: 6 },
    { category: "Meat", used: 3 },
    { category: null, used: 1 },
  ],
});

const MARCH = { periodStart: "2030-03-01", periodEnd: "2030-03-31" };

const renderPage = (credits: CreditSummary, onHistory = (params: unknown) => params) =>
  renderWithProviders(
    <CreditsProvider enabled>
      <CreditsPage />
    </CreditsProvider>,
    {
      route: "/credits",
      path: "/credits",
      user: makeUser({ role: "STORE" }),
      get: {
        "/credits/me": { credits },
        "/credits/me/history": (params: unknown) => {
          onHistory(params);
          return { history: historyFor((params as { year: number }).year) };
        },
      },
    },
  );

const hero = async () => (await screen.findByRole("heading", { name: "Mart 2030" })).closest("section")!;

describe("CreditsPage", () => {
  it("shows this month's balance in the hero", async () => {
    renderPage(makeCreditSummary({ ...MARCH, used: 10, available: 40, total: 50 }));

    const section = await hero();
    expect(within(section).getByTestId("credits-available")).toHaveTextContent("40");
    expect(within(section).getByTestId("credits-total")).toHaveTextContent(t("credits.page.ofTotal", { count: 50 }));
    expect(within(section).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "20");
    expect(within(section).getByRole("img", { name: t("credits.page.usedPercent", { percent: 20 }) })).toBeInTheDocument();
    expect(within(section).getByText(t("credits.page.usedPill", { count: 10 }))).toBeInTheDocument();
    expect(within(section).getByText(/^Ističu 31\.03\.2030\. · /)).toBeInTheDocument();
    expect(within(section).getByText(t("credits.page.donationsFree"))).toBeInTheDocument();
    expect(screen.queryByText(/Zadnje osvježeno/)).not.toBeInTheDocument();
  });

  it.each([
    [10, "bg-lime", "stroke-lime"],
    [38, "bg-warning-400", "stroke-warning-400"],
    [45, "bg-danger-400", "stroke-danger-400"],
  ])("colours %i of 50 used credits with %s", async (used, bar, ring) => {
    renderPage(makeCreditSummary({ ...MARCH, used, available: 50 - used }));

    expect((await screen.findByRole("progressbar")).firstElementChild).toHaveClass(bar);
    expect(screen.getByTestId("credits-ring")).toHaveClass(ring);
  });

  it("opens the rules tooltip on hover and keyboard focus, and Escape closes it", async () => {
    const user = userEvent.setup();
    renderPage(makeCreditSummary(MARCH));

    const button = await screen.findByRole("button", { name: t("credits.page.rules.title") });
    const tooltip = screen.getByRole("tooltip");
    expect(button).toHaveAttribute("aria-describedby", tooltip.id);
    expect(tooltip).toHaveAttribute("data-open", "false");
    expect(tooltip).toHaveTextContent(t("credits.page.rules.noRefund1"));

    await user.hover(button);
    expect(tooltip).toHaveAttribute("data-open", "true");
    await user.unhover(button);
    expect(tooltip).toHaveAttribute("data-open", "false");

    await user.tab();
    expect(button).toHaveFocus();
    expect(tooltip).toHaveAttribute("data-open", "true");
    await user.keyboard("{Escape}");
    expect(tooltip).toHaveAttribute("data-open", "false");
  });

  it("draws used, expired, current and empty months", async () => {
    renderPage(makeCreditSummary(MARCH));

    expect(await screen.findByTestId("month-column-1")).toHaveAttribute("data-state", "used");
    expect(screen.getByTestId("month-fill-1")).toHaveStyle({ height: "40%" });
    expect(screen.getByTestId("month-column-1")).toHaveAttribute("title", "januar: 20 / 50");
    expect(screen.getByTestId("month-column-2")).toHaveAttribute("data-state", "none");
    expect(screen.getByTestId("month-column-2")).toHaveAttribute("title", "februar: bez pretplate");
    expect(screen.queryByTestId("month-fill-2")).not.toBeInTheDocument();
    expect(screen.getByTestId("month-column-3")).toHaveAttribute("data-state", "current");
    expect(screen.getByTestId("month-fill-3")).toHaveStyle({ height: "20%" });
    expect(screen.getByTestId("month-column-4")).toHaveAttribute("data-state", "none");
    expect(screen.getByTestId("month-column-4")).toHaveAttribute("title", "april: budući mjesec");
    // The screen reader text of the chart.
    expect(screen.getByRole("list", { name: t("credits.page.monthlyTitle") })).toHaveTextContent("januar: 20 / 50");
  });

  it("loads another year from the year select", async () => {
    const years: unknown[] = [];
    renderPage(makeCreditSummary({ periodStart: "2027-01-01", periodEnd: "2027-01-31" }), (params) => years.push(params));

    const select = await screen.findByRole("combobox", { name: t("credits.page.year") });
    expect(within(select).getAllByRole("option").map((option) => option.textContent)).toEqual(["2027", "2026"]);
    await userEvent.selectOptions(select, "2026");
    expect(await screen.findByText(t("credits.page.categoriesPeriod", { year: 2026 }))).toBeInTheDocument();
    expect(years).toContainEqual({ year: 2026 });
  });

  it("shows the used categories against the most used one", async () => {
    renderPage(makeCreditSummary(MARCH));

    expect(await screen.findByTestId("category-bar-Fish")).toHaveStyle({ width: "100%" });
    expect(screen.getByTestId("category-bar-Meat")).toHaveStyle({ width: "50%" });
    // A charge without a category counts as Other.
    expect(screen.getByTestId("category-bar-Other")).toBeInTheDocument();
    expect(screen.queryByTestId("category-bar-Dairy")).not.toBeInTheDocument();
    expect(screen.getByText(t("credits.profile.creditsCount", { count: 6 }))).toBeInTheDocument();
  });

  it("says there is no subscription and links to it", async () => {
    renderPage(makeCreditSummary({ ...MARCH, subscription: null, hasActiveSubscription: false, total: 0, used: 0, available: 0 }));

    const section = await hero();
    expect(within(section).getByText(t("credits.page.noSubscription"))).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: t("credits.banner.noneLink") })).toHaveAttribute("href", "/my-profile#subscription");
    expect(within(section).getByTestId("credits-available")).toHaveTextContent("0");
    expect(within(section).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
    expect(within(section).queryByText(/^Ističu/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("credits-ring")).not.toBeInTheDocument();
  });
});
