import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import AddProductPage from "./AddProductPage.js";
import { dateInDays, formatDotDate } from "../utils/expiry.js";
import { productImageSrc } from "../utils/productImages.js";
import { apiMock, axiosError, creditError, makeUser, renderWithProviders, t } from "../test/utils.js";
import type { ProductTemplate } from "../types/index.js";

const TEMPLATE: ProductTemplate = {
  id: 3,
  store_id: 2,
  name: "Mlijeko 3.2%",
  description: "Kutija 1L",
  category: "Dairy",
  unit: "kom",
  original_price: "2.50",
  discounted_price: "1.20",
  quantity: "40",
  shelf_life_days: 2,
  image_url: "suggested:dairy",
  created_at: "2030-01-01T00:00:00.000Z",
  updated_at: "2030-01-01T00:00:00.000Z",
};

const renderPage = (templates: ProductTemplate[] = []) =>
  renderWithProviders(<AddProductPage />, {
    route: "/add-product",
    path: "/add-product",
    user: makeUser({ role: "STORE" }),
    get: { "/product-templates": { templates } },
  });

const categories = () => t("categories", { returnObjects: true }) as Record<string, string>;

// The picker once the templates have loaded (it is disabled while they load).
const picker = () =>
  waitFor(() => {
    const button = screen.getByTestId("template-picker");
    expect(button).toBeEnabled();
    return button;
  });
const openPicker = async () => userEvent.click(await picker());
// An option is named by its text: the name, then the category, price and quantity.
const option = (name: string) =>
  screen.getByRole("option", { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) });

const fillForm = async () => {
  await userEvent.type(screen.getByLabelText(t("product.name")), "Jogurt");
  await userEvent.type(screen.getByLabelText(t("product.description")), "Tečni jogurt");
  await userEvent.click(screen.getByRole("button", { name: categories().Dairy }));
  await userEvent.type(screen.getByLabelText(t("product.originalPrice"), { exact: false }), "3");
  await userEvent.type(screen.getByLabelText(t("product.discountedPrice"), { exact: false }), "1.5");
  await userEvent.type(screen.getByLabelText(t("product.quantity")), "20");
  await userEvent.selectOptions(screen.getByLabelText(t("product.unit")), "kom");
  await userEvent.click(screen.getByRole("button", { name: t("product.expiresTomorrow") }));
};

describe("AddProductPage", () => {
  it("marks the required fields and starts without errors", () => {
    renderPage();

    expect(screen.getByLabelText(t("product.name"))).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText(t("product.unit"))).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText(t("product.description"))).not.toHaveAttribute("aria-required");
    expect(screen.getByText(t("product.category"))).toHaveClass("after:content-['*']");
    expect(screen.getByText(t("user.requiredHint"))).toBeInTheDocument();
    expect(screen.queryByText(t("common.fieldRequired"))).not.toBeInTheDocument();
    expect(document.querySelector("[aria-invalid]")).toBeNull();
  });

  it("shows a field's error once it is left empty and clears it when filled", async () => {
    renderPage();
    const name = screen.getByLabelText(t("product.name"));

    await userEvent.click(name);
    await userEvent.tab();
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveAccessibleDescription(t("common.fieldRequired"));
    // Only the field that was left shows an error.
    expect(screen.getAllByText(t("common.fieldRequired"))).toHaveLength(1);

    await userEvent.type(name, "Jogurt");
    expect(name).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText(t("common.fieldRequired"))).not.toBeInTheDocument();
  });

  it("does not submit an incomplete form and focuses the first invalid field", async () => {
    renderPage();
    const submit = screen.getByRole("button", { name: t("product.addButton") });
    await userEvent.click(submit);

    expect(apiMock.post).not.toHaveBeenCalled();
    expect(submit).toBeEnabled();
    // Every required field: name, category, both prices, quantity, unit, expiry date.
    expect(screen.getAllByText(t("common.fieldRequired"))).toHaveLength(7);
    expect(screen.getByLabelText(t("product.name"))).toHaveFocus();
    expect(screen.getByRole("group", { name: t("product.category") })).toHaveAccessibleDescription(
      t("common.fieldRequired"),
    );

    await userEvent.type(screen.getByLabelText(t("product.name")), "Jogurt");
    await userEvent.click(submit);
    expect(screen.getByRole("button", { name: categories().Meat })).toHaveFocus();

    await userEvent.click(screen.getByRole("button", { name: categories().Dairy }));
    expect(screen.getByRole("group", { name: t("product.category") })).not.toHaveAccessibleDescription();
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it("does not require a description", async () => {
    apiMock.post.mockResolvedValue({ data: {} });
    renderPage();

    await fillForm();
    await userEvent.clear(screen.getByLabelText(t("product.description")));
    await userEvent.click(screen.getByRole("button", { name: t("product.addButton") }));

    expect(apiMock.post).toHaveBeenCalledWith("/products", expect.objectContaining({ name: "Jogurt", description: "" }));
  });

  it("creates the product and opens its details", async () => {
    const success = vi.spyOn(toast, "success");
    apiMock.post.mockResolvedValue({ data: { message: "Product created successfully.", product: { id: 77 } } });
    renderPage();

    await fillForm();
    await userEvent.click(screen.getByRole("button", { name: t("product.addButton") }));

    expect(apiMock.post).toHaveBeenCalledWith("/products", {
      name: "Jogurt",
      description: "Tečni jogurt",
      category: "Dairy",
      original_price: "3",
      discounted_price: "1.5",
      quantity: "20",
      unit: "kom",
      expiry_date: dateInDays(1),
      image_url: null,
    });
    expect(apiMock.post).toHaveBeenCalledTimes(1);
    expect(success).toHaveBeenCalledWith(t("product.addedSuccess"));
    expect(await screen.findByTestId("location")).toHaveTextContent("/products/77");
  });

  it("also saves a template when the toggle is on and says so", async () => {
    apiMock.post.mockResolvedValue({ data: { template: { ...TEMPLATE, id: 99, name: "Jogurt" } } });
    const success = vi.spyOn(toast, "success");
    renderPage();

    await fillForm();
    await userEvent.click(screen.getByText(t("templates.saveToggle")));
    await userEvent.click(screen.getByRole("button", { name: t("product.addButton") }));

    expect(apiMock.post).toHaveBeenCalledWith(
      "/product-templates",
      expect.objectContaining({ name: "Jogurt", category: "Dairy", unit: "kom", shelf_life_days: 1 }),
    );
    expect(success).toHaveBeenCalledWith(t("product.addedSuccess"));
    expect(success).toHaveBeenCalledWith(t("templates.saved"));
  });

  it("keeps the added product when saving the template fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    apiMock.post
      .mockResolvedValueOnce({ data: { message: "Product created successfully.", product: { id: 77 } } })
      .mockRejectedValueOnce(axiosError(500, "An error occurred while saving the template."));
    const success = vi.spyOn(toast, "success");
    const error = vi.spyOn(toast, "error");
    renderPage();

    await fillForm();
    await userEvent.click(screen.getByText(t("templates.saveToggle")));
    await userEvent.click(screen.getByRole("button", { name: t("product.addButton") }));

    expect(await screen.findByTestId("location")).toHaveTextContent("/products/77");
    expect(success).toHaveBeenCalledWith(t("product.addedSuccess"));
    expect(success).not.toHaveBeenCalledWith(t("templates.saved"));
    expect(error).toHaveBeenCalledWith(t("templates.saveError"));
  });

  it("shows the server error when creating fails", async () => {
    const error = vi.spyOn(toast, "error");
    apiMock.post.mockRejectedValue(axiosError(400, "Discounted price cannot be higher than the original price."));
    renderPage();

    await fillForm();
    await userEvent.click(screen.getByRole("button", { name: t("product.addButton") }));

    expect(error).toHaveBeenCalledWith("Discounted price cannot be higher than the original price.");
    expect(error).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(t("product.addError"))).not.toBeInTheDocument();
    expect(screen.queryByTestId("location")).not.toBeInTheDocument();
  });

  it("explains a missing credit and links to the top-up", async () => {
    const error = vi.spyOn(toast, "error");
    apiMock.post.mockRejectedValue(creditError(true));
    renderPage();

    await fillForm();
    await userEvent.click(screen.getByRole("button", { name: t("product.addButton") }));

    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent(t("credits.insufficient.noCredits"));
    expect(within(notice).getByRole("link", { name: t("credits.insufficient.topUpLink") })).toHaveAttribute(
      "href",
      "/my-profile#topup",
    );
    expect(error).not.toHaveBeenCalled();
    expect(screen.queryByText(t("product.addError"))).not.toBeInTheDocument();
  });

  it("fills the form from a template and clears it when the template is picked again", async () => {
    renderPage([TEMPLATE]);
    await openPicker();
    await userEvent.click(option(TEMPLATE.name));

    expect(screen.getByLabelText(t("product.name"))).toHaveValue(TEMPLATE.name);
    expect(screen.getByLabelText(t("product.quantity"))).toHaveValue("40");
    // Prices show the decimal comma; the form keeps the point.
    expect(screen.getByLabelText(t("product.discountedPrice"), { exact: false })).toHaveValue("1,20");
    expect(screen.getByLabelText(t("product.expiryDate"))).toHaveValue(formatDotDate(dateInDays(2)));
    expect(screen.getByText(t("templates.updateToggle"))).toBeInTheDocument();
    // The panel closed and the button names the applied template.
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(await picker()).toHaveTextContent(TEMPLATE.name);
    expect(await picker()).toHaveFocus();

    await openPicker();
    expect(option(TEMPLATE.name)).toHaveAttribute("aria-selected", "true");
    await userEvent.click(option(TEMPLATE.name));
    expect(screen.getByLabelText(t("product.name"))).toHaveValue("");
  });

  it("takes the template's image and publishes the product with it", async () => {
    apiMock.post.mockResolvedValue({ data: {} });
    renderPage([TEMPLATE]);
    await openPicker();
    await userEvent.click(option(TEMPLATE.name));
    expect(screen.getByAltText(t("productImage.current"))).toHaveAttribute("src", productImageSrc("suggested:dairy"));

    await userEvent.click(screen.getByRole("button", { name: t("product.addButton") }));
    expect(apiMock.post).toHaveBeenCalledWith(
      "/products",
      expect.objectContaining({ image_url: "suggested:dairy", discounted_price: "1.20" }),
    );
  });

  it("saves the chosen image with the template", async () => {
    apiMock.post.mockResolvedValue({ data: { template: { ...TEMPLATE, id: 99, name: "Jogurt" } } });
    renderPage();
    await fillForm();
    await userEvent.click(screen.getByRole("button", { name: t("productImage.suggested") }));
    await userEvent.click(screen.getByRole("button", { name: t("productImage.galleryOption", { number: 1 }) }));
    await userEvent.click(screen.getByRole("button", { name: t("productImage.select") }));
    await userEvent.click(screen.getByText(t("templates.saveToggle")));
    await userEvent.click(screen.getByRole("button", { name: t("product.addButton") }));

    expect(apiMock.post).toHaveBeenCalledWith("/products", expect.objectContaining({ image_url: "suggested:meat" }));
    expect(apiMock.post).toHaveBeenCalledWith(
      "/product-templates",
      expect.objectContaining({ image_url: "suggested:meat" }),
    );
  });

  it("deletes a template after confirming", async () => {
    apiMock.delete.mockResolvedValue({ data: {} });
    renderPage([TEMPLATE]);
    await openPicker();

    await userEvent.click(screen.getByRole("button", { name: t("templates.deleteNamed", { name: TEMPLATE.name }) }));
    expect(apiMock.delete).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: t("templates.deleteConfirmNamed", { name: TEMPLATE.name }) }));

    expect(apiMock.delete).toHaveBeenCalledWith("/product-templates/3");
    expect(screen.getByTestId("template-picker")).toBeDisabled();
    expect(screen.getByTestId("template-picker")).toHaveTextContent(t("templates.none"));
  });

  it("picks a template with the keyboard and filters by the search", async () => {
    renderPage([TEMPLATE, { ...TEMPLATE, id: 4, name: "Kifla", category: "Bakery" }]);
    const button = await picker();
    expect(button).toHaveAttribute("aria-haspopup", "listbox");
    expect(button).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const search = screen.getByRole("combobox", { name: t("templates.search") });
    expect(search).toHaveFocus();
    expect(within(screen.getByRole("listbox")).getAllByRole("option")).toHaveLength(2);

    await userEvent.type(search, "kif");
    expect(within(screen.getByRole("listbox")).getAllByRole("option")).toHaveLength(1);
    await userEvent.clear(search);
    await userEvent.keyboard("{ArrowDown}");
    expect(search).toHaveAttribute("aria-activedescendant", option("Kifla").id);
    await userEvent.keyboard("{Enter}");
    expect(screen.getByLabelText(t("product.name"))).toHaveValue("Kifla");
    expect(button).toHaveFocus();
  });

  it("closes the template panel with Escape and a click outside", async () => {
    renderPage([TEMPLATE]);
    const button = await picker();
    await userEvent.click(button);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    await userEvent.click(button);
    await userEvent.click(screen.getByRole("heading", { name: t("product.basicsSection") }));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("disables the template picker while loading and without templates", async () => {
    renderPage();
    expect(screen.getByTestId("template-picker")).toBeDisabled();
    expect(screen.getByTestId("template-picker")).toHaveTextContent(t("templates.choose"));
    await waitFor(() => expect(screen.getByTestId("template-picker")).toHaveTextContent(t("templates.none")));
    expect(screen.getByTestId("template-picker")).toBeDisabled();
  });

  it("links the CSV import and explains it in a tooltip", async () => {
    renderPage();
    expect(screen.getByRole("link", { name: t("importProducts.link") })).toHaveAttribute("href", "/import-products");

    const info = screen.getByRole("button", { name: t("quickEntry.csvHelp.title") });
    const tooltip = screen.getByRole("tooltip", { hidden: true });
    expect(info).toHaveAttribute("aria-describedby", tooltip.id);
    expect(tooltip).toHaveAttribute("data-open", "false");
    expect(tooltip).toHaveTextContent(t("quickEntry.csvHelp.good1", { rows: 500, size: 1 }));

    act(() => info.focus());
    expect(tooltip).toHaveAttribute("data-open", "true");
    await userEvent.keyboard("{Escape}");
    expect(tooltip).toHaveAttribute("data-open", "false");
  });
});
