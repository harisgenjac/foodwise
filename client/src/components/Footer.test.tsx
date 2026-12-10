import { fireEvent, screen, within } from "@testing-library/react";
import Footer, { FOOTER_CONTACT_URL, FOOTER_INFO_LINKS, FOOTER_LEGAL_LINKS, FOOTER_SOCIAL_LINKS } from "./Footer.js";
import i18n from "../i18n/config.js";
import { apiMock, makeUser, renderWithProviders, t } from "../test/utils.js";
import { NOW } from "../test/clock.js";
import { BRAND_NAME } from "../utils/brand.js";

describe("Footer", () => {
  const renderFooter = (props: { flush?: boolean; bottomNavSpace?: boolean } = {}) =>
    renderWithProviders(<Footer {...props} />, { route: "/orders", path: "/orders", user: makeUser() });

  it("shows the logo, the information and legal links, the social accounts and the copyright", () => {
    renderFooter();

    // The name starts with the visible brand name (WCAG 2.5.3 Label in Name).
    const toTop = screen.getByRole("button", { name: "Još vrijedi, na vrh stranice" });
    expect(toTop).toHaveTextContent(BRAND_NAME);
    const info = screen.getByRole("navigation", { name: t("footer.infoLabel") });
    // The first text node is the visible label (the external link adds a screen reader hint after it).
    expect(within(info).getAllByRole("link").map((link) => link.firstChild?.textContent)).toEqual(
      FOOTER_INFO_LINKS.map(({ key }) => t(`footer.${key}`)),
    );
    expect(within(info).getAllByRole("link").map((link) => link.firstChild?.textContent)).toEqual(["O nama", "Podrška", "Kontakt", "Postani partner"]);
    const legal = screen.getByRole("navigation", { name: t("footer.legalLabel") });
    expect(within(legal).getAllByRole("link").map((link) => link.textContent)).toEqual(
      FOOTER_LEGAL_LINKS.map(({ key }) => t(`footer.${key}`)),
    );
    const social = screen.getByRole("list", { name: t("footer.socialLabel") });
    expect(within(social).getAllByRole("link").map((link) => link.getAttribute("aria-label"))).toEqual(
      FOOTER_SOCIAL_LINKS.map(({ name }) => name),
    );
    // Twice: in the legal bar, and under the social icons for phones (each hidden on the other size).
    expect(screen.getAllByText(`© ${NOW.getFullYear()} Još vrijedi. Sva prava zadržana.`)).toHaveLength(2);
    // The footer asks the server for nothing.
    expect(apiMock.get.mock.calls.map(([url]) => url).filter((url) => url !== "/users/me" && url !== "/cities" && url !== "/cart")).toEqual([]);
  });

  it("does not navigate from the links whose pages do not exist yet", () => {
    renderFooter();
    for (const name of [t("footer.about"), t("footer.privacy"), "Instagram"]) {
      const link = screen.getByRole("link", { name });
      const click = new MouseEvent("click", { bubbles: true, cancelable: true });
      fireEvent(link, click);
      expect(click.defaultPrevented).toBe(true);
    }
    expect(screen.queryByTestId("location")).not.toBeInTheDocument();
  });

  it("opens Kontakt (LinkedIn) in a new tab and tells screen readers so", () => {
    renderFooter();
    const contact = screen.getByRole("link", { name: "Kontakt (otvara se u novoj kartici)" });
    expect(contact).toHaveAttribute("href", FOOTER_CONTACT_URL);
    expect(contact).toHaveAttribute("target", "_blank");
    expect(contact).toHaveAttribute("rel", "noopener noreferrer");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    fireEvent(contact, click);
    expect(click.defaultPrevented).toBe(false);
  });

  describe("the logo", () => {
    const scrollTo = vi.fn();
    beforeEach(() => vi.stubGlobal("scrollTo", scrollTo));
    afterEach(() => {
      vi.unstubAllGlobals();
      scrollTo.mockReset();
    });

    it("scrolls smoothly to the top and moves the focus to the page's heading", () => {
      vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query }));
      renderWithProviders(
        <>
          <h1>Narudžbe</h1>
          <Footer />
        </>,
        { route: "/orders", path: "/orders", user: makeUser() },
      );
      fireEvent.click(screen.getByRole("button", { name: t("footer.toTop", { brand: BRAND_NAME }) }));
      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
      const heading = screen.getByRole("heading", { name: "Narudžbe" });
      expect(heading).toHaveFocus();
      expect(heading).toHaveAttribute("tabindex", "-1");
    });

    it("jumps without animation when the user prefers reduced motion", () => {
      vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce"), media: query }));
      renderFooter();
      fireEvent.click(screen.getByRole("button", { name: t("footer.toTop", { brand: BRAND_NAME }) }));
      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
    });
  });

  it("on a phone leaves out the legal bar, puts the copyright under the social icons and keeps room for the bottom bar", () => {
    renderFooter({ bottomNavSpace: true });
    // Below sm the dark legal bar is hidden (its links are in the menu drawer); from sm up it is as before.
    expect(screen.getByTestId("footer-legal-bar")).toHaveClass("hidden", "sm:flex");
    const copyright = screen.getByTestId("footer-copyright-phone");
    expect(copyright).toHaveClass("sm:hidden");
    expect(copyright).toHaveTextContent(`© ${NOW.getFullYear()} Još vrijedi. Sva prava zadržana.`);
    // Right after the social icons.
    expect(screen.getByRole("list", { name: t("footer.socialLabel") }).nextElementSibling).toBe(copyright);
    // The fixed bottom bar (56 px and its border) and the safe area never cover it.
    expect(copyright.closest("footer")!.firstElementChild!.nextElementSibling!.nextElementSibling).toHaveClass(
      "pb-[calc(3.5rem+1px+1.5rem+env(safe-area-inset-bottom))]",
      "sm:pb-10",
    );
  });

  it("keeps room above itself for the arch, except where the page ends in a band (flush)", () => {
    const { container, unmount } = renderFooter();
    expect(container.querySelector("footer")).toHaveClass("mt-14");
    expect(screen.getByTestId("footer-arch")).toBeInTheDocument();
    unmount();

    const flush = renderFooter({ flush: true });
    expect(flush.container.querySelector("footer")).not.toHaveClass("mt-14");
  });

  it("is in English in the English interface", async () => {
    await i18n.changeLanguage("en");
    renderFooter();
    expect(screen.getByRole("link", { name: "About us" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "How we calculate impact" })).toBeInTheDocument();
    expect(screen.getAllByText(`© ${NOW.getFullYear()} Još vrijedi. All rights reserved.`)).toHaveLength(2);
  });
});
