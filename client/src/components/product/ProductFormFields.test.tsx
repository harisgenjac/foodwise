import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProductFormFields, { EMPTY_PRODUCT_FORM } from "./ProductFormFields.js";
import { dateInDays, formatDotDate } from "../../utils/expiry.js";
import { t } from "../../test/utils.js";
import type { ProductFormValues } from "../../types/index.js";

const renderFields = (values: Partial<ProductFormValues> = {}, minExpiryDate?: string) => {
  const onChange = vi.fn();
  render(
    <ProductFormFields values={{ ...EMPTY_PRODUCT_FORM, ...values }} onChange={onChange} minExpiryDate={minExpiryDate} />,
  );
  return onChange;
};

describe("ProductFormFields", () => {
  it("locks quantity and expiry date of a published product and says why", () => {
    render(
      <ProductFormFields
        values={{ ...EMPTY_PRODUCT_FORM, quantity: "10", expiry_date: "2030-01-05" }}
        onChange={vi.fn()}
        stockLocked
      />,
    );
    expect(screen.getByLabelText(t("product.quantity"))).toBeDisabled();
    expect(screen.getByLabelText(t("product.expiryDate"))).toBeDisabled();
    expect(screen.getByText(t("product.stockLocked"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("product.expiresTomorrow") })).not.toBeInTheDocument();
    expect(screen.getByLabelText(t("product.name"))).toBeEnabled();
  });

  it("opens the decimal keyboard for prices and the quantity", () => {
    renderFields();
    // The price labels also hold the "KM" suffix, so they are matched by their start.
    for (const label of [t("product.originalPrice"), t("product.discountedPrice"), t("product.quantity")]) {
      expect(screen.getByLabelText(new RegExp(`^${label}`))).toHaveAttribute("inputmode", "decimal");
    }
  });

  it("wraps long category names instead of cutting them off", () => {
    renderFields();
    const label = screen.getByText(t("categories.Dairy"));
    expect(label).not.toHaveClass("truncate");
    expect(label).toHaveClass("break-words");
    expect(label.closest("button")).toHaveClass("min-h-12");
  });

  it("reports text, number and select changes by field", async () => {
    const onChange = renderFields();

    await userEvent.type(screen.getByLabelText(t("product.name")), "M");
    expect(onChange).toHaveBeenLastCalledWith("name", "M");

    await userEvent.type(screen.getByLabelText(t("product.originalPrice"), { exact: false }), "5");
    expect(onChange).toHaveBeenLastCalledWith("original_price", "5");

    await userEvent.selectOptions(screen.getByLabelText(t("product.unit")), "kg");
    expect(onChange).toHaveBeenLastCalledWith("unit", "kg");
  });

  it("renders a button per category and marks the selected one", async () => {
    const onChange = renderFields({ category: "Dairy" });
    const categories = t("categories", { returnObjects: true }) as Record<string, string>;

    expect(screen.getByRole("button", { name: categories.Dairy })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: categories.Meat })).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(screen.getByRole("button", { name: categories.Meat }));
    expect(onChange).toHaveBeenCalledWith("category", "Meat");
  });

  it("shows the discount percentage for valid prices", () => {
    renderFields({ original_price: "10", discounted_price: "7.5" });
    expect(screen.getByText(t("product.discountBadge", { percent: 25 }))).toBeInTheDocument();
  });

  it("warns when the discounted price is not lower", () => {
    renderFields({ original_price: "5", discounted_price: "6" });
    expect(screen.getByText(t("product.discountInvalid"))).toBeInTheDocument();
  });

  it("shows nothing about the discount until both prices are set", () => {
    renderFields({ original_price: "5" });
    expect(screen.queryByText(t("product.discountInvalid"))).not.toBeInTheDocument();
  });

  it("fills the expiry date from the shortcuts and applies the minimum date", async () => {
    const onChange = renderFields({}, "2026-10-20");
    // The hidden native picker behind the dd.mm.yyyy. field holds the minimum.
    expect(screen.getByTestId("date-picker")).toHaveAttribute("min", "2026-10-20");

    await userEvent.click(screen.getByRole("button", { name: t("product.expiresTomorrow") }));
    expect(onChange).toHaveBeenCalledWith("expiry_date", dateInDays(1));

    await userEvent.click(screen.getByRole("button", { name: t("product.expiresInDays", { count: 7 }) }));
    expect(onChange).toHaveBeenCalledWith("expiry_date", dateInDays(7));
  });

  it("shows prices and the quantity with a decimal comma and reports them with a point", async () => {
    const onChange = renderFields({ original_price: "14.4", quantity: "2.5" });
    expect(screen.getByLabelText(t("product.originalPrice"))).toHaveValue("14,4");
    expect(screen.getByLabelText(t("product.quantity"))).toHaveValue("2,5");
    expect(screen.getByLabelText(t("product.discountedPrice"))).toHaveAttribute("placeholder", "0,00");

    await userEvent.type(screen.getByLabelText(t("product.discountedPrice")), "9,5");
    // Each keystroke on the empty (controlled) field: a lone comma is reported as "0.".
    expect(onChange).toHaveBeenCalledWith("discounted_price", "0.");
    // A letter is not taken: the field keeps its value.
    onChange.mockClear();
    await userEvent.type(screen.getByLabelText(t("product.discountedPrice")), "x");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows the expiry date as dd.mm.yyyy. and takes a typed one", async () => {
    const onChange = renderFields({ expiry_date: "2030-01-05" });
    const field = screen.getByLabelText(t("product.expiryDate"));
    expect(field).toHaveValue("05.01.2030.");

    await userEvent.clear(field);
    await userEvent.type(field, "06012030");
    expect(field).toHaveValue("06.01.2030");
    await userEvent.tab();
    expect(onChange).toHaveBeenLastCalledWith("expiry_date", "2030-01-06");
    expect(formatDotDate("2030-01-06")).toBe("06.01.2030.");
  });

  it("gives every category its tinted icon tile and marks the chosen one", () => {
    renderFields({ category: "Fish" });
    const fish = screen.getByRole("button", { name: t("categories.Fish") });
    expect(fish).toHaveClass("border-brand-800", "bg-brand-50");
    expect(fish.querySelector("span")).toHaveClass("bg-info-100");
  });
});
