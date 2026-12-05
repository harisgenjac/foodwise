import { screen } from "@testing-library/react";
import ProductPreview from "./ProductPreview.js";
import { makeProduct, makeUser, renderWithProviders, t } from "../../test/utils.js";
import type { ProductFormValues } from "../../types/index.js";

const VALUES: ProductFormValues = {
  name: "Piletina",
  description: "",
  category: "Meat",
  original_price: "10.00",
  discounted_price: "6.00",
  quantity: "8",
  unit: "kg",
  expiry_date: "2030-01-05",
  image_url: "",
};

describe("ProductPreview", () => {
  it("shows a saved product's real added date and its available quantity on Edit product", async () => {
    const saved = makeProduct({ quantity: "8", available_quantity: "5", unit: "kg", created_at: "2026-11-20T09:00:00Z" });
    renderWithProviders(<ProductPreview values={VALUES} saved={saved} />, { user: makeUser({ role: "STORE" }) });
    expect(await screen.findByText(t("myProducts.addedOn", { date: "20.11.2026." }))).toBeInTheDocument();
    expect(screen.getByTestId("product-available")).toHaveTextContent("5 kg");
  });

  it("shows today and the typed quantity for a new product", async () => {
    renderWithProviders(<ProductPreview values={VALUES} />, { user: makeUser({ role: "STORE" }) });
    expect(await screen.findByTestId("product-available")).toHaveTextContent("8 kg");
  });
});
