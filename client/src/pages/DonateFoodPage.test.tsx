import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import DonateFoodPage from "./DonateFoodPage.js";
import { apiMock, axiosError, makeDonation, makeUser, renderWithProviders, t } from "../test/utils.js";
import { dateInDays, formatDisplayDate } from "../utils/expiry.js";
import { SUGGESTED_IMAGES } from "../utils/productImages.js";
import { getDonationImage } from "../utils/donations.js";
import type { DonationOffer } from "../types/index.js";

const renderPage = (donations: DonationOffer[] | ((params: unknown) => unknown)) =>
  renderWithProviders(<DonateFoodPage />, {
    route: "/donate-food",
    path: "/donate-food",
    user: makeUser({ role: "STORE" }),
    get: {
      "/donations/mine": typeof donations === "function" ? donations : { donations },
    },
  });

const card = (name: string) =>
  screen.getAllByTestId("donation-card").find((element) => within(element).queryByRole("heading", { name }))!;

// The value next to a label in a card's details box.
const detail = (cardElement: HTMLElement, label: string) =>
  within(cardElement).getByText(label, { selector: "dt" }).nextElementSibling;

describe("DonateFoodPage", () => {
  it("shows the header, the info cards and no count chip", async () => {
    renderPage([makeDonation()]);
    expect(await screen.findByRole("heading", { level: 1, name: t("donations.title") })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t("donations.newButton") })).toHaveAttribute("href", "/donate-food/new");
    expect(screen.getByText(t("donations.info.title"))).toBeInTheDocument();
    expect(screen.getByText(t("donations.typeDescriptions.SPONSORED"))).toBeInTheDocument();
    expect(screen.queryByText(/^1 donacij/)).not.toBeInTheDocument();
  });

  it("shows a free donation's card", async () => {
    renderPage([
      makeDonation({
        id: 1,
        name: "Grah",
        category: "Meals",
        unit: "portion",
        quantity: "17",
        expiry_date: dateInDays(0),
        pickup_from: "20:00:00",
        pickup_until: "22:00:00",
        allergens: ["celery"],
        serving_temperature: "HOT",
        created_at: "2026-12-01T10:00:00.000Z",
      }),
    ]);
    await screen.findByRole("heading", { name: "Grah" });
    const grah = card("Grah");

    expect(within(grah).getByTestId("donation-type-badge")).toHaveTextContent(t("donations.typeBadges.FREE"));
    expect(within(grah).getByText(t("donations.categories.Meals"))).toBeInTheDocument();
    expect(within(grah).getByText(t("donations.card.published", { date: "01/12/2026" }))).toBeInTheDocument();
    expect(within(grah).getByTestId("donation-status")).toHaveTextContent(t("donations.statuses.Available"));
    expect(detail(grah, t("donations.card.donorPays"))).toHaveTextContent(t("donations.card.free"));
    expect(detail(grah, t("dashboard.quantity"))).toHaveTextContent("17 porcija");
    expect(detail(grah, t("donations.card.expiry"))).toHaveTextContent(t("donations.card.today"));
    expect(detail(grah, t("donations.card.pickup"))).toHaveTextContent("20:00 – 22:00");
    expect(within(grah).getByText(t("donations.temperatures.HOT"))).toBeInTheDocument();
    expect(within(grah).getByText(t("donations.allergens.celery"))).toBeInTheDocument();
  });

  it("shows a paid donation's price per unit, tomorrow and no pickup window", async () => {
    renderPage([
      makeDonation({
        id: 2,
        name: "Peciva",
        donation_type: "SPONSORED",
        original_price: "4",
        donation_price: "1.5",
        quantity: "40",
        expiry_date: dateInDays(1),
      }),
      makeDonation({ id: 3, name: "Mlijeko", expiry_date: dateInDays(5) }),
    ]);
    await screen.findByRole("heading", { name: "Peciva" });
    const peciva = card("Peciva");

    expect(within(peciva).getByTestId("donation-type-badge")).toHaveTextContent(t("donations.typeBadges.SPONSORED"));
    expect(detail(peciva, t("donations.card.donorPays"))).toHaveTextContent("1,50 KM / kom");
    expect(detail(peciva, t("dashboard.quantity"))).toHaveTextContent("40 kom");
    expect(detail(peciva, t("donations.card.expiry"))).toHaveTextContent(t("donations.card.tomorrow"));
    expect(detail(peciva, t("donations.card.pickup"))).toHaveTextContent("—");
    expect(detail(card("Mlijeko"), t("donations.card.expiry"))).toHaveTextContent(formatDisplayDate(dateInDays(5)));
  });

  it("shows the donation's own image, or the category's", async () => {
    renderPage([
      makeDonation({ id: 1, name: "Hljeb", image_url: "suggested:bakery" }),
      makeDonation({ id: 2, name: "Grah", category: "Meals" }),
    ]);
    expect(await screen.findByAltText("Hljeb")).toHaveAttribute("src", SUGGESTED_IMAGES[5]!.src);
    expect(screen.getByAltText("Grah")).toHaveAttribute("src", getDonationImage("Meals"));
  });

  it("offers edit and a round delete for an active donation, only a full delete for an expired one", async () => {
    renderPage([
      makeDonation({ id: 1, name: "Aktivna" }),
      makeDonation({ id: 2, name: "Istekla", status: "Expired" }),
    ]);
    await screen.findByRole("heading", { name: "Aktivna" });

    const active = card("Aktivna");
    expect(within(active).getByRole("link", { name: t("donations.editLabel", { name: "Aktivna" }) })).toHaveAttribute(
      "href",
      "/donate-food/1/edit",
    );
    const roundDelete = within(active).getByRole("button", { name: t("donations.delete.label", { name: "Aktivna" }) });
    expect(roundDelete).not.toHaveTextContent(t("donations.delete.button"));
    expect(within(active).getByAltText("Aktivna")).not.toHaveClass("grayscale");

    const expired = card("Istekla");
    expect(within(expired).queryByRole("link")).not.toBeInTheDocument();
    expect(within(expired).getByRole("button", { name: t("donations.delete.label", { name: "Istekla" }) })).toHaveTextContent(
      t("donations.delete.button"),
    );
    expect(within(expired).getByTestId("donation-status")).toHaveTextContent(t("donations.statuses.Expired"));
    expect(within(expired).getByAltText("Istekla")).toHaveClass("grayscale");
  });

  describe("filters", () => {
    const renderWithParams = () => {
      const params: unknown[] = [];
      renderPage((query) => {
        params.push(query);
        return { donations: [makeDonation()] };
      });
      return params;
    };

    it("filters by type and status in the panel, with chips and the count", async () => {
      const params = renderWithParams();
      await userEvent.click(await screen.findByRole("button", { name: t("listFilters.button") }));
      const panel = screen.getByRole("dialog", { name: t("listFilters.title") });

      await userEvent.click(within(panel).getByRole("button", { name: t("donations.filters.types.SPONSORED") }));
      await waitFor(() => expect(params.at(-1)).toEqual({ name: "", type: "SPONSORED", status: "", limit: 12 }));
      expect(within(panel).getByRole("button", { name: t("donations.filters.types.SPONSORED") })).toHaveAttribute(
        "aria-pressed",
        "true",
      );

      await userEvent.click(within(panel).getByRole("button", { name: t("donations.statuses.Expired") }));
      await waitFor(() => expect(params.at(-1)).toEqual({ name: "", type: "SPONSORED", status: "Expired", limit: 12 }));

      await userEvent.click(within(panel).getByRole("button", { name: t("listFilters.close") }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getAllByTestId("active-filter").map((chip) => chip.textContent)).toEqual([
        expect.stringContaining(t("donations.filters.types.SPONSORED")),
        expect.stringContaining(t("donations.statuses.Expired")),
      ]);
      expect(screen.getByTestId("filter-count")).toHaveTextContent("2");
    });

    it("removes one filter with its chip and everything with Očisti", async () => {
      const params = renderWithParams();
      await userEvent.click(await screen.findByRole("button", { name: t("listFilters.button") }));
      const panel = screen.getByRole("dialog");
      await userEvent.click(within(panel).getByRole("button", { name: t("donations.filters.types.FREE") }));
      await userEvent.click(within(panel).getByRole("button", { name: t("donations.statuses.Available") }));
      await userEvent.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

      await userEvent.click(
        screen.getByRole("button", { name: t("listFilters.remove", { filter: t("donations.filters.type") }) }),
      );
      await waitFor(() => expect(params.at(-1)).toEqual({ name: "", type: "", status: "Available", limit: 12 }));

      await userEvent.type(screen.getByPlaceholderText(t("donations.searchPlaceholder")), "hlj");
      await userEvent.click(screen.getByRole("button", { name: t("listFilters.clear") }));
      await waitFor(() => expect(params.at(-1)).toEqual({ name: "", type: "", status: "", limit: 12 }));
      expect(screen.queryByTestId("active-filter")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: t("listFilters.clear") })).toBeDisabled();
    });
  });

  it("shows an empty state with a link to a new donation", async () => {
    renderPage([]);
    const empty = await screen.findByTestId("donations-empty");
    expect(within(empty).getByText(t("donations.emptyTitle"))).toBeInTheDocument();
    expect(within(empty).getByRole("link", { name: t("donations.newButton") })).toHaveAttribute("href", "/donate-food/new");
  });

  it("shows a no-results state that clears the filters", async () => {
    const params: unknown[] = [];
    renderPage((query) => {
      params.push(query);
      return { donations: [] };
    });
    await userEvent.type(await screen.findByPlaceholderText(t("donations.searchPlaceholder")), "x");
    const empty = await screen.findByTestId("donations-empty");
    expect(within(empty).getByText(t("donations.noResultsTitle"))).toBeInTheDocument();

    await userEvent.click(within(empty).getByRole("button", { name: t("filters.clear") }));
    await waitFor(() => expect(params.at(-1)).toEqual({ name: "", type: "", status: "", limit: 12 }));
    expect(await screen.findByText(t("donations.emptyTitle"))).toBeInTheDocument();
  });

  it("deletes a donation after confirmation", async () => {
    const success = vi.spyOn(toast, "success");
    apiMock.delete.mockResolvedValue({ data: { message: "Donation deleted." } });
    renderPage([makeDonation({ id: 7, name: "Hljeb" })]);

    await userEvent.click(await screen.findByRole("button", { name: t("donations.delete.label", { name: "Hljeb" }) }));
    const dialog = screen.getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: t("donations.delete.confirm") }));

    expect(apiMock.delete).toHaveBeenCalledWith("/donations/7");
    expect(success).toHaveBeenCalledWith(t("donations.delete.success"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("offers returning a moved product to the offer instead of deleting it", async () => {
    const success = vi.spyOn(toast, "success");
    apiMock.post.mockResolvedValue({ data: { message: "Donation returned to the offer." } });
    renderPage([makeDonation({ id: 7, name: "Jogurt", source_product_id: 3 })]);

    await userEvent.click(await screen.findByRole("button", { name: t("donations.delete.label", { name: "Jogurt" }) }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(t("donations.delete.returnTitle"))).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: t("donations.delete.deleteForGood") })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: t("donations.delete.returnButton") }));

    expect(apiMock.post).toHaveBeenCalledWith("/donations/7/return-to-product");
    expect(apiMock.delete).not.toHaveBeenCalled();
    expect(success).toHaveBeenCalledWith(t("donations.delete.returnSuccess"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("deletes a moved product's donation for good when chosen", async () => {
    apiMock.delete.mockResolvedValue({ data: {} });
    renderPage([makeDonation({ id: 7, name: "Hljeb", source_product_id: 3 })]);

    await userEvent.click(await screen.findByRole("button", { name: t("donations.delete.label", { name: "Hljeb" }) }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: t("donations.delete.deleteForGood") }));

    expect(apiMock.delete).toHaveBeenCalledWith("/donations/7");
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it("offers only deleting for a donation that did not come from a product", async () => {
    renderPage([makeDonation({ id: 7, name: "Hljeb" })]);

    await userEvent.click(await screen.findByRole("button", { name: t("donations.delete.label", { name: "Hljeb" }) }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).queryByRole("button", { name: t("donations.delete.returnButton") })).not.toBeInTheDocument();
    expect(within(dialog).getByText(t("donations.delete.title"))).toBeInTheDocument();
  });

  it("shows the server error when deleting fails", async () => {
    const error = vi.spyOn(toast, "error");
    apiMock.delete.mockRejectedValue(axiosError(403, "You are not allowed to delete this donation."));
    renderPage([makeDonation({ id: 7, name: "Hljeb" })]);

    await userEvent.click(await screen.findByRole("button", { name: t("donations.delete.label", { name: "Hljeb" }) }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: t("donations.delete.confirm") }));

    expect(error).toHaveBeenCalledWith("You are not allowed to delete this donation.");
  });
});
