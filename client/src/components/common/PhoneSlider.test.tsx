import { render, screen } from "@testing-library/react";
import PhoneSlider from "./PhoneSlider.js";

// jsdom has no matchMedia: the phone width (below sm) is stubbed; reduced motion is off.
const phoneWidth = (matches: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("max-width") ? matches : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));

const renderSlider = (nextLabel?: string) =>
  render(
    <PhoneSlider
      label="Nove narudžbe"
      itemWidthClassName="auto-cols-[290px]"
      gridClassName="sm:grid-cols-2 xl:grid-cols-4"
      testId="row"
      {...(nextLabel && { nextLabel })}
    >
      <article>Prva</article>
      <article>Druga</article>
    </PhoneSlider>,
  );

describe("PhoneSlider", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is a named, focusable row that scrolls sideways on a phone, bleeding to the screen edges", () => {
    phoneWidth(true);
    renderSlider();
    const row = screen.getByRole("region", { name: "Nove narudžbe" });
    expect(row).toBe(screen.getByTestId("row"));
    expect(row).toHaveAttribute("tabindex", "0");
    expect(row).toHaveClass("overflow-x-auto", "snap-x", "snap-mandatory", "scroll-px-4", "-mx-4", "px-4", "auto-cols-[290px]");
    // The grid from sm up is as before.
    expect(row).toHaveClass("sm:grid-flow-row", "sm:overflow-visible", "sm:grid-cols-2", "xl:grid-cols-4");
    expect(row.children).toHaveLength(2);
  });

  it("is a plain grid from the tablet width up (no region, no tab stop)", () => {
    phoneWidth(false);
    renderSlider();
    const row = screen.getByTestId("row");
    expect(row).not.toHaveAttribute("role");
    expect(row).not.toHaveAttribute("aria-label");
    expect(row).not.toHaveAttribute("tabindex");
  });

  it("has a next arrow only when asked, hidden while the row cannot move forward", () => {
    phoneWidth(true);
    const { unmount } = renderSlider();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    unmount();

    renderSlider("Sljedeće ponude");
    // jsdom lays nothing out, so the row never overflows and the arrow stays hidden.
    const arrow = screen.getByLabelText("Sljedeće ponude");
    expect(arrow).not.toBeVisible();
    expect(arrow).toHaveAttribute("aria-controls", screen.getByTestId("row").id);
    expect(arrow).toHaveClass("sm:hidden");
  });

  it("moves one card forward with the arrow once the row overflows", async () => {
    phoneWidth(true);
    renderSlider("Sljedeće ponude");
    const row = screen.getByTestId("row");
    Object.defineProperty(row, "scrollWidth", { configurable: true, value: 900 });
    Object.defineProperty(row, "clientWidth", { configurable: true, value: 360 });
    row.scrollBy = vi.fn();
    row.dispatchEvent(new Event("scroll"));
    const arrow = await screen.findByRole("button", { name: "Sljedeće ponude" });
    arrow.click();
    expect(row.scrollBy).toHaveBeenCalledWith({ left: expect.any(Number), behavior: "smooth" });
  });
});
