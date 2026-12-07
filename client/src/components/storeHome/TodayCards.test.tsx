import { screen, within } from "@testing-library/react";
import TodayCards from "./TodayCards.js";
import { CreditsProvider } from "../../context/CreditsContext.js";
import { makeCreditSummary, makeUser, renderWithProviders, t } from "../../test/utils.js";
import { NOON, freezeClock, inMinutes as minutesFromNow } from "../../test/clock.js";
import type { CreditSummary, StoreHomeToday } from "../../types/index.js";

const TODAY: StoreHomeToday = {
  pending: 3,
  first_deadline: null,
  to_prepare: 5,
  first_ready_at: null,
  hand_over_courier: 1,
  hand_over_pickup: 1,
  expiring_today: 4,
};

const renderCards = (today: StoreHomeToday | null, credits: Partial<CreditSummary> = {}) =>
  renderWithProviders(
    <CreditsProvider enabled>
      <TodayCards today={today} />
    </CreditsProvider>,
    {
      user: makeUser({ role: "STORE" }),
      get: { "/credits/me": { credits: makeCreditSummary(credits) } },
    },
  );

const card = (testId: string) => within(screen.getByTestId(testId));
const lineOf = (testId: string) => card(testId).getByTestId("today-card-line").textContent;
// From the frozen test clock (test/clock.ts).
const inMinutes = (minutes: number) => minutesFromNow(minutes).toISOString();

describe("TodayCards", () => {
  it("shows the title with today's date and five link cards with their numbers", async () => {
    renderCards({ ...TODAY, first_deadline: inMinutes(8), first_ready_at: "2026-11-20T12:00:00" });

    expect(screen.getByRole("heading", { level: 2, name: "Danas" })).toBeInTheDocument();
    expect(screen.getByTestId("today-pending")).toHaveAttribute("href", "/orders?status=Pending");
    expect(card("today-pending").getByText("3")).toBeInTheDocument();
    expect(lineOf("today-pending")).toBe("Prva ističe za 8 min");
    // Like every other card: no orange frame or line.
    expect(screen.getByTestId("today-pending")).toHaveClass("border-neutral-100");
    expect(card("today-pending").getByTestId("today-card-line")).toHaveClass("text-neutral-600");

    expect(screen.getByTestId("today-prepare")).toHaveAttribute("href", "/packing");
    expect(lineOf("today-prepare")).toBe("Prva do 12:00");
    expect(screen.getByTestId("today-hand-over")).toHaveAttribute("href", "/pickups");
    expect(card("today-hand-over").getByText("2")).toBeInTheDocument();
    expect(lineOf("today-hand-over")).toBe("1 kurir · 1 lično preuzimanje");
    expect(screen.getByTestId("today-expiring")).toHaveAttribute("href", "/my-products?expiry=0");
    expect(lineOf("today-expiring")).toBe("proizvoda u vašoj ponudi");
  });

  it("uses Bosnian plurals and leaves out an empty handover method", () => {
    renderCards({ ...TODAY, hand_over_courier: 0, hand_over_pickup: 3, expiring_today: 1 });
    expect(lineOf("today-hand-over")).toBe("3 lična preuzimanja");
    expect(lineOf("today-expiring")).toBe("proizvod u vašoj ponudi");
  });

  it("shows a later deadline as a time, and quiet cards when nothing waits", () => {
    freezeClock(NOON);
    const { unmount } = renderCards({ ...TODAY, first_deadline: inMinutes(120) });
    expect(lineOf("today-pending")).toBe("Prva ističe danas u 14:00");
    unmount();

    renderCards({ ...TODAY, pending: 0, to_prepare: 0, hand_over_courier: 0, hand_over_pickup: 0 });
    expect(lineOf("today-pending")).toBe(t("storeHome.today.pendingNone"));
    expect(lineOf("today-prepare")).toBe(t("storeHome.today.prepareNone"));
    expect(lineOf("today-hand-over")).toBe(t("storeHome.today.handOverNone"));
  });

  it("says tomorrow for a deadline after midnight", () => {
    // Thursday 22:30: two hours later is Friday 00:30.
    freezeClock(new Date(2030, 0, 10, 22, 30));
    renderCards({ ...TODAY, first_deadline: inMinutes(120) });
    expect(lineOf("today-pending")).toBe("Prva ističe sutra u 00:30");
  });

  // Saturday 27 March 2027, 23:30: two hours later is Sunday 01:30 (the clocks go forward at 02:00
  // that night, so the day is 23 hours long and now + 24 h would already be Monday).
  it("says tomorrow for a deadline after midnight on the evening before the spring DST change", () => {
    freezeClock(new Date(2027, 2, 27, 23, 30));
    renderCards({ ...TODAY, first_deadline: inMinutes(120) });
    expect(lineOf("today-pending")).toBe("Prva ističe sutra u 01:30");
  });

  it("shows the month's credits with a bar coloured like the Credits page", async () => {
    const { unmount } = renderCards(TODAY, { hasActiveSubscription: true, total: 50, used: 16, available: 34 });
    expect(await card("today-credits").findByText("34")).toBeInTheDocument();
    expect(card("today-credits").getByText("/ 50")).toBeInTheDocument();
    expect(lineOf("today-credits")).toBe("Ovaj mjesec · dovoljno za 34 objave");
    expect(screen.getByTestId("today-credits")).toHaveAttribute("href", "/credits");
    expect(screen.getByTestId("today-credits-bar")).toHaveClass("bg-success-600");
    unmount();

    const almost = renderCards(TODAY, { hasActiveSubscription: true, total: 50, used: 40, available: 10 });
    expect(await screen.findByTestId("today-credits-bar")).toHaveClass("bg-warning-500");
    almost.unmount();

    renderCards(TODAY, { hasActiveSubscription: true, total: 50, used: 46, available: 4 });
    expect(await screen.findByTestId("today-credits-bar")).toHaveClass("bg-danger-500");
  });

  it("links to the subscription section without a plan", async () => {
    renderCards(TODAY, { hasActiveSubscription: false, total: 0, used: 0, available: 0 });
    expect(await card("today-credits").findByText("Nema pretplate")).toBeInTheDocument();
    expect(screen.getByTestId("today-credits")).toHaveAttribute("href", "/my-profile#subscription");
    expect(screen.queryByTestId("today-credits-bar")).not.toBeInTheDocument();
  });

  it("shows pulse cards while loading", () => {
    renderCards(null);
    expect(screen.getByTestId("store-today").querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByTestId("today-pending")).not.toBeInTheDocument();
  });

  describe("on a phone, one horizontal row", () => {
    // jsdom has no matchMedia: the phone width (below sm) is stubbed.
    const phoneWidth = (matches: boolean) =>
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));

    afterEach(() => vi.unstubAllGlobals());

    it("is a region named Danas that the arrow keys can scroll, with the cards in the same order", () => {
      phoneWidth(true);
      renderCards(TODAY);

      // The section is named Danas by its heading too; the row is the inner region.
      const row = screen.getByTestId("today-cards");
      expect(row).toHaveAttribute("role", "region");
      expect(row).toHaveAccessibleName(t("storeHome.today.title"));
      expect(row).toHaveAttribute("tabindex", "0");
      expect(row).toHaveClass("overflow-x-auto", "snap-x", "snap-mandatory", "-mx-4", "sm:grid-cols-2");
      expect(within(row).getAllByRole("link").map((link) => link.dataset.testid)).toEqual([
        "today-pending",
        "today-prepare",
        "today-hand-over",
        "today-expiring",
        "today-credits",
      ]);
    });

    it("is a plain grid from the tablet width up (no region, no tab stop)", () => {
      phoneWidth(false);
      renderCards(TODAY);

      const row = screen.getByTestId("today-cards");
      expect(row).not.toHaveAttribute("role");
      expect(row).not.toHaveAttribute("aria-label");
      expect(row).not.toHaveAttribute("tabindex");
    });
  });
});
