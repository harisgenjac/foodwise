import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import AddDonationPage from "./AddDonationPage.js";
import { apiMock, axiosError, makeUser, renderWithProviders, t } from "../test/utils.js";
import { dateInDays } from "../utils/expiry.js";
import { GENERIC_PRODUCT_IMAGE, SUGGESTED_IMAGES } from "../utils/productImages.js";
import type { User } from "../types/index.js";

const renderPage = async (user: User = makeUser({ role: "STORE" })) => {
  renderWithProviders(<AddDonationPage />, {
    route: "/donate-food/new",
    path: "/donate-food/new",
    user,
  });
  await screen.findByRole("heading", { level: 1, name: t("donations.form.addTitle") });
};

const field = (key: string) => screen.getByLabelText(t(key), { exact: false });
const submit = () => userEvent.click(screen.getByRole("button", { name: t("donations.form.submitAdd") }));
const preview = () => screen.getByTestId("donation-preview");

const fillBasics = async () => {
  await userEvent.type(field("donations.form.name"), "Hljeb");
  await userEvent.click(screen.getByRole("button", { name: t("categories.Bakery") }));
  await userEvent.type(field("donations.form.originalPrice"), "2");
  await userEvent.type(field("donations.form.quantity"), "20");
  await userEvent.selectOptions(field("donations.form.unit"), "kom");
  await userEvent.click(screen.getByRole("button", { name: t("donations.card.tomorrow") }));
};

describe("AddDonationPage", () => {
  it("shows the breadcrumbs, the title and the buttons", async () => {
    await renderPage();
    const breadcrumbs = screen.getByRole("navigation", { name: /./ });
    for (const link of within(breadcrumbs).getAllByRole("link", { name: t("donations.title") })) {
      expect(link).toHaveAttribute("href", "/donate-food");
    }
    expect(within(breadcrumbs).getByText(t("donations.form.addTitle"))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t("donations.form.cancel") })).toHaveAttribute("href", "/donate-food");
    expect(screen.getByText(t("user.requiredHint"))).toBeInTheDocument();
  });

  it("publishes a free donation without a price or image and returns to the list", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Donation published successfully." } });
    await renderPage();

    expect(screen.queryByLabelText(t("donations.form.donationPrice"), { exact: false })).not.toBeInTheDocument();
    await fillBasics();
    await submit();

    expect(apiMock.post).toHaveBeenCalledWith(
      "/donations",
      expect.objectContaining({
        donation_type: "FREE",
        name: "Hljeb",
        category: "Bakery",
        donation_price: null,
        expiry_date: dateInDays(1),
        allergens: [],
        pickup_from: null,
        image_url: null,
      }),
    );
    expect(await screen.findByTestId("location")).toHaveTextContent("/donate-food");
  });

  it("picks the type with radio cards, and the paid one shows the donor's price", async () => {
    await renderPage();
    const free = screen.getByRole("radio", { name: new RegExp(t("donations.types.FREE")) });
    const paid = screen.getByRole("radio", { name: new RegExp(t("donations.types.SPONSORED")) });
    expect(free).toBeChecked();
    expect(screen.queryByLabelText(t("donations.form.donationPrice"), { exact: false })).not.toBeInTheDocument();

    await userEvent.click(paid);
    expect(paid).toBeChecked();
    expect(field("donations.form.donationPrice")).toHaveAttribute("aria-required", "true");
    expect(screen.getByText(t("donations.form.donationPrice"), { selector: "label" })).toHaveClass("after:content-['*']");

    await userEvent.click(free);
    expect(screen.queryByLabelText(t("donations.form.donationPrice"), { exact: false })).not.toBeInTheDocument();
  });

  it("asks for a donor price lower than the value on a paid donation", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("radio", { name: new RegExp(t("donations.types.SPONSORED")) }));
    await fillBasics();

    await submit();
    const price = field("donations.form.donationPrice");
    expect(price).toHaveAccessibleDescription(t("common.fieldRequired"));
    expect(price).toHaveFocus();

    await userEvent.type(price, "3");
    await submit();
    expect(price).toHaveAccessibleDescription(t("donations.form.priceInvalid"));
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it("marks the empty required fields on submit and sends nothing", async () => {
    await renderPage();
    expect(screen.queryByText(t("common.fieldRequired"))).not.toBeInTheDocument();
    expect(field("donations.form.originalPrice")).toHaveAttribute("aria-required", "true");

    await submit();
    // Name, category, value, quantity, unit and the last day.
    expect(screen.getAllByText(t("common.fieldRequired"))).toHaveLength(6);
    expect(field("donations.form.name")).toHaveFocus();
    expect(field("donations.form.description")).not.toHaveAttribute("aria-invalid");
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it("chooses the category as pressed pills", async () => {
    await renderPage();
    const bakery = screen.getByRole("button", { name: t("categories.Bakery") });
    expect(bakery).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(bakery);
    expect(bakery).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: t("categories.Fish") }));
    expect(bakery).toHaveAttribute("aria-pressed", "false");
  });

  it("sends the date of a 'najkasnije' shortcut", async () => {
    apiMock.post.mockResolvedValue({ data: {} });
    await renderPage();
    await fillBasics();
    const inThreeDays = screen.getByRole("button", { name: t("donations.form.inDays", { count: 3 }) });
    await userEvent.click(inThreeDays);
    expect(inThreeDays).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: t("donations.card.tomorrow") })).toHaveAttribute("aria-pressed", "false");
    await submit();
    expect(apiMock.post).toHaveBeenCalledWith("/donations", expect.objectContaining({ expiry_date: dateInDays(3) }));
  });

  it("shows the date field for another date and sends the typed date", async () => {
    apiMock.post.mockResolvedValue({ data: {} });
    await renderPage();
    await fillBasics();
    expect(screen.queryByLabelText(t("donations.form.customDate"), { exact: false })).not.toBeInTheDocument();

    const other = screen.getByRole("button", { name: t("donations.form.otherDate") });
    await userEvent.click(other);
    expect(other).toHaveAttribute("aria-pressed", "true");
    const date = screen.getByLabelText(t("donations.form.customDate"), { exact: false, selector: "input" });
    await userEvent.clear(date);
    await userEvent.type(date, "15/01/2030");
    await userEvent.tab();
    await submit();

    expect(apiMock.post).toHaveBeenCalledWith("/donations", expect.objectContaining({ expiry_date: "2030-01-15" }));
  });

  it("flags a pickup window that ends before it starts", async () => {
    await renderPage();
    await fillBasics();
    await userEvent.type(field("donations.form.pickupFrom"), "18:00");
    await userEvent.type(field("donations.form.pickupUntil"), "09:00");
    await submit();

    expect(field("donations.form.pickupUntil")).toHaveAccessibleDescription(t("donations.form.invalidPickup"));
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it("starts a restaurant on meals in portions and sends the allergens and the serving", async () => {
    apiMock.post.mockResolvedValue({ data: {} });
    await renderPage(makeUser({ role: "RESTAURANT" }));
    expect(screen.getByRole("heading", { name: t("donations.form.mealSection") })).toBeInTheDocument();

    expect(field("donations.form.unit")).toHaveValue("portion");
    await userEvent.type(field("donations.form.name"), "Grah");
    await userEvent.type(field("donations.form.originalPrice"), "8");
    await userEvent.type(field("donations.form.quantity"), "10");
    await userEvent.click(screen.getByRole("button", { name: t("donations.card.today") }));

    const celery = screen.getByRole("button", { name: t("donations.allergens.celery") });
    const milk = screen.getByRole("button", { name: t("donations.allergens.milk") });
    await userEvent.click(celery);
    await userEvent.click(milk);
    await userEvent.click(milk);
    expect(celery).toHaveAttribute("aria-pressed", "true");
    expect(milk).toHaveAttribute("aria-pressed", "false");

    expect(screen.getByRole("button", { name: t("donations.form.noTemperature") })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: t("donations.temperatures.HOT") }));
    expect(screen.getByRole("button", { name: t("donations.temperatures.HOT") })).toHaveAttribute("aria-pressed", "true");
    await submit();

    expect(apiMock.post).toHaveBeenCalledWith(
      "/donations",
      expect.objectContaining({ category: "Meals", unit: "portion", allergens: ["celery"], serving_temperature: "HOT" }),
    );
  });

  it("hides the meal details for other categories", async () => {
    await renderPage();
    expect(screen.queryByRole("heading", { name: t("donations.form.mealSection") })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: t("donations.categories.Meals") }));
    expect(screen.getByRole("heading", { name: t("donations.form.mealSection") })).toBeInTheDocument();
  });

  it("uploads an image to the donation images and sends its URL", async () => {
    apiMock.post.mockImplementation((url: string) =>
      Promise.resolve({ data: url === "/donations/images" ? { image_url: "/uploads/products/5-1-ab.png" } : {} }),
    );
    await renderPage();
    expect(screen.getByText(t("productImage.generic"))).toBeInTheDocument();

    await userEvent.upload(
      screen.getByLabelText(t("productImage.upload")),
      new File([new Uint8Array(10)], "photo.png", { type: "image/png" }),
    );
    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith("/donations/images", expect.any(FormData)));
    expect(await screen.findByRole("button", { name: t("productImage.remove") })).toBeInTheDocument();

    await fillBasics();
    await submit();
    expect(apiMock.post).toHaveBeenLastCalledWith(
      "/donations",
      expect.objectContaining({ image_url: "/uploads/products/5-1-ab.png" }),
    );
  });

  it("picks a suggested image in the popup, shows it in the preview and removes it", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: t("productImage.suggested") }));
    const dialog = screen.getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: t("productImage.galleryOption", { number: 6 }) }));
    await userEvent.click(within(dialog).getByRole("button", { name: t("productImage.select") }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // The preview is inert, so role queries skip it.
    expect(preview().querySelector("img")).toHaveAttribute("src", SUGGESTED_IMAGES[5]!.src);
    expect(screen.queryByText(t("productImage.generic"))).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: t("productImage.remove") }));
    expect(screen.getByText(t("productImage.generic"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("productImage.remove") })).not.toBeInTheDocument();
  });

  it("closes the suggested images popup on Escape", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: t("productImage.suggested") }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the generic image when the category changes", async () => {
    await renderPage();
    expect(screen.getByAltText(t("productImage.none"))).toHaveAttribute("src", GENERIC_PRODUCT_IMAGE);
    await userEvent.click(screen.getByRole("button", { name: t("donations.categories.Meals") }));
    await userEvent.click(screen.getByRole("button", { name: t("categories.Bakery") }));
    expect(screen.getByAltText(t("productImage.none"))).toHaveAttribute("src", GENERIC_PRODUCT_IMAGE);
    expect(preview().querySelector("img")).toHaveAttribute("src", GENERIC_PRODUCT_IMAGE);
  });

  it("updates the live preview as the form changes", async () => {
    await renderPage();
    expect(preview()).toHaveAttribute("aria-hidden", "true");
    expect(within(preview()).getByText(t("donations.form.namePlaceholder"))).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: new RegExp(t("donations.types.SPONSORED")) }));
    await fillBasics();
    await userEvent.type(field("donations.form.donationPrice"), "1.5");
    await userEvent.type(field("donations.form.description"), "Jutarnja peciva");

    expect(within(preview()).getByText("Hljeb")).toBeInTheDocument();
    expect(within(preview()).getByText("Jutarnja peciva")).toBeInTheDocument();
    expect(within(preview()).getByText(t("donations.typeBadges.SPONSORED"))).toBeInTheDocument();
    expect(within(preview()).getByText(t("categories.Bakery"))).toBeInTheDocument();
    expect(within(preview()).getByText("1,50 KM / kom")).toBeInTheDocument();
    expect(within(preview()).getByText("20 kom")).toBeInTheDocument();
    expect(within(preview()).getByText(t("donations.card.tomorrow"))).toBeInTheDocument();
  });

  it("shows the server error in a toast and stays on the form", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    apiMock.post.mockRejectedValue(axiosError(400, "Expiry date cannot be in the past."));
    const errorToast = vi.spyOn(toast, "error");
    await renderPage();
    await fillBasics();
    await submit();

    await waitFor(() => expect(errorToast).toHaveBeenCalledWith("Expiry date cannot be in the past."));
    expect(errorToast).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Expiry date cannot be in the past.")).not.toBeInTheDocument();
    expect(screen.queryByTestId("location")).not.toBeInTheDocument();
  });
});
