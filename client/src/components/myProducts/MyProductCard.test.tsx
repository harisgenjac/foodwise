import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Pencil } from "lucide-react";
import MyProductCard from "./MyProductCard.js";
import { makeProduct, t } from "../../test/utils.js";
import { GENERIC_PRODUCT_IMAGE } from "../../utils/productImages.js";
import type { Product } from "../../types/index.js";

const renderCard = (overrides: Partial<Product> = {}) =>
  render(
    <MemoryRouter>
      <MyProductCard
        product={makeProduct(overrides)}
        actions={[{ key: "edit", label: t("myProducts.editButton"), icon: Pencil, onSelect: vi.fn() }]}
        menuOpen={false}
        onMenuOpenChange={vi.fn()}
      />
    </MemoryRouter>,
  );

const card = () => screen.getByTestId("product-card");

describe("MyProductCard", () => {
  it("shows the discount, the old and the new price, what is left and the date it was added", () => {
    renderCard({ original_price: "14.40", discounted_price: "9.50", available_quantity: "8", unit: "kg", created_at: "2026-12-02T10:00:00" });
    expect(screen.getByTestId("product-discount")).toHaveTextContent("−34%");
    expect(screen.getByTestId("product-old-price")).toHaveTextContent("14,40 KM");
    expect(screen.getByTestId("product-old-price")).toHaveClass("line-through");
    expect(screen.getByTestId("product-price")).toHaveTextContent("9,50 KM");
    expect(screen.getByTestId("product-price")).toHaveClass("text-accent-700");
    expect(screen.getByTestId("product-available")).toHaveTextContent("8 kg");
    // Every value ends at the card's right edge, as the price.
    for (const id of ["product-price", "product-available", "product-expiry"]) {
      expect(screen.getByTestId(id).closest("dd")).toHaveClass("text-right");
    }
    expect(within(card()).getByText(t("myProducts.addedOn", { date: "02.12.2026." }))).toBeInTheDocument();
  });

  it("shows no discount and no old price at the full price", () => {
    renderCard({ original_price: "5.00", discounted_price: "5.00" });
    expect(screen.queryByTestId("product-discount")).not.toBeInTheDocument();
    expect(screen.queryByTestId("product-old-price")).not.toBeInTheDocument();
  });

  it("links the name and Detalji to the product page and names the category", () => {
    renderCard({ id: 7, name: "Pastrmka", category: "Fish" });
    expect(screen.getByRole("heading", { name: "Pastrmka" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pastrmka" })).toHaveAttribute("href", "/products/7");
    expect(screen.getByRole("link", { name: t("myProducts.details") })).toHaveAttribute("href", "/products/7");
    expect(within(card()).getByText(t("categories.Fish"))).toBeInTheDocument();
  });

  it("shows the product's image, or the category's icon on its tint without one", () => {
    const { unmount } = renderCard({ name: "Sir", image_url: "suggested:dairy" });
    expect(screen.getByRole("img", { name: "Sir" })).toBeInTheDocument();
    unmount();
    renderCard({ name: "Sir", image_url: null, category: "Dairy" });
    expect(screen.queryByRole("img", { name: "Sir" })).not.toBeInTheDocument();
    expect(card().firstElementChild).toHaveClass("bg-warning-100");
  });

  it.each([
    [0, "myProducts.expiresToday"],
    [1, "myProducts.expiresTomorrow"],
  ])("says Danas / Sutra in red %i days before the expiry", (days, key) => {
    renderCard({ days_until_expiry: days });
    expect(screen.getByTestId("product-expiry")).toHaveTextContent(t(key));
    expect(screen.getByTestId("product-expiry")).toHaveClass("text-danger-700");
  });

  it("shows the date, red from two days left", () => {
    const { unmount } = renderCard({ days_until_expiry: 2, expiry_date: "2026-12-04" });
    expect(screen.getByTestId("product-expiry")).toHaveTextContent("04.12.2026.");
    expect(screen.getByTestId("product-expiry")).toHaveClass("text-danger-700");
    unmount();
    renderCard({ days_until_expiry: 3, expiry_date: "2026-12-05" });
    expect(screen.getByTestId("product-expiry")).toHaveTextContent("05.12.2026.");
    expect(screen.getByTestId("product-expiry")).not.toHaveClass("text-danger-700");
  });

  it.each([
    ["Available", "myProducts.status.Available"],
    ["Sold", "myProducts.status.Sold"],
    ["Expired", "myProducts.status.Expired"],
  ] as const)("shows the %s status", (status, key) => {
    renderCard({ status, days_until_expiry: status === "Expired" ? -1 : 5 });
    expect(screen.getByTestId("product-status")).toHaveTextContent(t(key));
  });

  it("shows an expired product's date in red, not Danas", () => {
    renderCard({ status: "Expired", days_until_expiry: 0, expiry_date: "2026-12-02" });
    expect(screen.getByTestId("product-expiry")).toHaveTextContent("02.12.2026.");
    expect(screen.getByTestId("product-expiry")).toHaveClass("text-danger-700");
  });

  it("as a preview has no link, no menu and a greyed Details", () => {
    render(
      <MemoryRouter>
        <MyProductCard product={makeProduct({ name: "Pastrmka" })} preview />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(within(card()).getByRole("heading", { name: "Pastrmka" })).toBeInTheDocument();
    expect(within(card()).getByText(t("myProducts.details"))).toHaveClass("opacity-60");
  });

  it("as a preview without an image shows the generic product image, not the category's icon", () => {
    render(
      <MemoryRouter>
        <MyProductCard product={makeProduct({ name: "Pastrmka", image_url: null, category: "Fish" })} preview />
      </MemoryRouter>,
    );
    expect(within(card()).getByRole("img")).toHaveAttribute("src", GENERIC_PRODUCT_IMAGE);
  });
});
