import { productImageSrc } from "../utils/productImages.js";

// src/test/setup.ts mocks this module for every test; here the real helper is checked.
const { API_ORIGIN, apiOrigin, assetUrl } = await vi.importActual<typeof import("./axios.js")>("./axios.js");

describe("assetUrl", () => {
  it("puts uploads on the backend", () => {
    expect(assetUrl("/uploads/logos/2-1-ab.png")).toBe(`${API_ORIGIN}/uploads/logos/2-1-ab.png`);
  });

  it("leaves the demo's images on the client's own origin (public/demo/)", () => {
    expect(assetUrl("/demo/logos/zrno-market.svg")).toBe("/demo/logos/zrno-market.svg");
    expect(productImageSrc("/demo/products/banane.webp")).toBe("/demo/products/banane.webp");
  });
});

describe("apiOrigin", () => {
  it("is the page's own origin in a production build", () => {
    expect(apiOrigin({ DEV: false })).toBe("");
  });

  it("is the local backend on the dev server", () => {
    expect(apiOrigin({ DEV: true })).toBe("http://localhost:3000");
  });

  it("follows VITE_API_URL when it is set", () => {
    expect(apiOrigin({ DEV: false, VITE_API_URL: "http://localhost:3100" })).toBe("http://localhost:3100");
    expect(apiOrigin({ DEV: true, VITE_API_URL: "" })).toBe("");
  });
});
