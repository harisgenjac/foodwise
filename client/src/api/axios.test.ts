import { productImageSrc } from "../utils/productImages.js";

// src/test/setup.ts mocks this module for every test; here the real helper is checked.
const { API_ORIGIN, assetUrl } = await vi.importActual<typeof import("./axios.js")>("./axios.js");

describe("assetUrl", () => {
  it("puts uploads on the backend", () => {
    expect(assetUrl("/uploads/logos/2-1-ab.png")).toBe(`${API_ORIGIN}/uploads/logos/2-1-ab.png`);
  });

  it("leaves the demo's images on the client's own origin (public/demo/)", () => {
    expect(assetUrl("/demo/logos/zrno-market.svg")).toBe("/demo/logos/zrno-market.svg");
    expect(productImageSrc("/demo/products/banane.webp")).toBe("/demo/products/banane.webp");
  });
});
