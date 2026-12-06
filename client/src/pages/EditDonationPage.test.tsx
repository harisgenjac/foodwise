import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import EditDonationPage from "./EditDonationPage.js";
import { apiMock, makeDonation, makeUser, renderWithProviders, t } from "../test/utils.js";
import { dateInDays } from "../utils/expiry.js";
import type { DonationOffer } from "../types/index.js";

const renderPage = (donation: DonationOffer) => {
  renderWithProviders(<EditDonationPage />, {
    route: `/donate-food/${donation.id}/edit`,
    path: "/donate-food/:id/edit",
    user: makeUser({ role: "RESTAURANT" }),
    get: { [`/donations/${donation.id}`]: { donation } },
  });
};

const paidMeal = makeDonation({
  id: 5,
  name: "Pileći rižoto",
  donation_type: "SPONSORED",
  category: "Meals",
  unit: "portion",
  quantity: "17",
  original_price: "4",
  donation_price: "1.5",
  // Nine days after the frozen test clock (test/clock.ts), which setup.ts sets before this file loads.
  expiry_date: dateInDays(9),
  allergens: ["milk"],
  serving_temperature: "HOT",
  image_url: "suggested:other",
});

describe("EditDonationPage", () => {
  it("fills the form with the donation and names it in the breadcrumbs", async () => {
    renderPage(paidMeal);
    expect(await screen.findByRole("heading", { level: 1, name: t("donations.form.editTitle") })).toBeInTheDocument();
    expect(within(screen.getByRole("navigation", { name: /./ })).getByText("Pileći rižoto", { selector: "[aria-current]" })).toBeInTheDocument();

    expect(screen.getByRole("radio", { name: new RegExp(t("donations.types.SPONSORED")) })).toBeChecked();
    expect(screen.getByLabelText(t("donations.form.donationPrice"), { exact: false })).toHaveValue("1,5");
    expect(screen.getByRole("button", { name: t("donations.categories.Meals") })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: t("donations.allergens.milk") })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: t("donations.temperatures.HOT") })).toHaveAttribute("aria-pressed", "true");
    // Nine days away is none of the shortcuts, so the date field is open with the date.
    expect(screen.getByRole("button", { name: t("donations.form.otherDate") })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText(t("donations.form.customDate"), { exact: false, selector: "input" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("productImage.remove") })).toBeInTheDocument();
  });

  it("saves the changes with the kept image and returns to the list", async () => {
    vi.spyOn(toast, "success");
    apiMock.put.mockResolvedValue({ data: { message: "Donation updated successfully." } });
    renderPage(paidMeal);
    const name = await screen.findByLabelText(t("donations.form.name"), { exact: false });
    await userEvent.clear(name);
    await userEvent.type(name, "Rižoto");
    await userEvent.click(screen.getByRole("button", { name: t("donations.form.submitEdit") }));

    expect(apiMock.put).toHaveBeenCalledWith(
      "/donations/5",
      expect.objectContaining({
        name: "Rižoto",
        donation_type: "SPONSORED",
        donation_price: "1.5",
        expiry_date: dateInDays(9),
        image_url: "suggested:other",
      }),
    );
    expect(await screen.findByTestId("location")).toHaveTextContent("/donate-food");
  });

  it("opens a shortcut date on its pill", async () => {
    renderPage(makeDonation({ id: 6, expiry_date: dateInDays(1) }));
    expect(await screen.findByRole("button", { name: t("donations.card.tomorrow") })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByLabelText(t("donations.form.customDate"), { exact: false })).not.toBeInTheDocument();
  });

  it("does not edit an expired donation", async () => {
    renderPage(makeDonation({ id: 7, status: "Expired" }));
    expect(await screen.findByText(t("donations.form.notFoundTitle"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("donations.form.submitEdit") })).not.toBeInTheDocument();
  });
});
