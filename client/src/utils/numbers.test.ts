import { formatNumber, normalizeDecimal, parseDecimal } from "./numbers.js";

describe("formatNumber", () => {
  it("formats with the interface language's separators", () => {
    expect(formatNumber(1246.5, "bs", 2)).toBe("1.246,50");
    expect(formatNumber(873.94, "bs", 1)).toBe("873,9");
    expect(formatNumber(1246.5, "en", 2)).toBe("1,246.50");
    expect(formatNumber(873.94, "en", 1)).toBe("873.9");
  });

  it("drops trailing decimals down to minDigits", () => {
    expect(formatNumber(24, "bs", 1, 0)).toBe("24");
    expect(formatNumber(0.8, "bs", 1, 0)).toBe("0,8");
    expect(formatNumber(1200, "bs", 1, 0)).toBe("1.200");
  });
});

describe("normalizeDecimal", () => {
  it("takes a comma or a point and keeps a point", () => {
    expect(normalizeDecimal("0,5")).toBe("0.5");
    expect(normalizeDecimal("0.5")).toBe("0.5");
    expect(normalizeDecimal("2,")).toBe("2.");
    expect(normalizeDecimal(",5")).toBe("0.5");
    expect(normalizeDecimal(" 12 ")).toBe("12");
    expect(normalizeDecimal("")).toBe("");
  });

  it("rejects a second separator, a minus and letters", () => {
    expect(normalizeDecimal("1.234,5")).toBeNull();
    expect(normalizeDecimal("0,5,")).toBeNull();
    expect(normalizeDecimal("-2")).toBeNull();
    expect(normalizeDecimal("5kg")).toBeNull();
  });
});

describe("parseDecimal", () => {
  it("reads a comma and a point alike", () => {
    expect(parseDecimal("0,5")).toBe(0.5);
    expect(parseDecimal("0.5")).toBe(0.5);
    expect(parseDecimal("2,5")).toBe(2.5);
    expect(parseDecimal(" 4 ")).toBe(4);
    expect(parseDecimal("0")).toBe(0);
  });

  it("is null when empty, negative, ambiguous or not a number", () => {
    expect(parseDecimal("")).toBeNull();
    expect(parseDecimal(",")).toBeNull();
    expect(parseDecimal("-1")).toBeNull();
    expect(parseDecimal("1.234,5")).toBeNull();
    expect(parseDecimal("abc")).toBeNull();
  });

  it("limits the decimals when asked", () => {
    expect(parseDecimal("3,20", 2)).toBe(3.2);
    expect(parseDecimal("3,205", 2)).toBeNull();
  });
});
