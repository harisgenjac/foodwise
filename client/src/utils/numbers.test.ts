import { formatCompactStat, formatNumber, normalizeDecimal, parseDecimal } from "./numbers.js";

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

describe("formatCompactStat", () => {
  it("keeps the decimals below 1.000", () => {
    expect(formatCompactStat(999.99, "KM", "bs", 2)).toEqual({ value: "999,99", unit: "KM" });
    expect(formatCompactStat(873.94, "kg", "bs", 1)).toEqual({ value: "873,9", unit: "kg" });
    expect(formatCompactStat(0, "KM", "bs", 2)).toEqual({ value: "0,00", unit: "KM" });
  });

  it("drops the decimals from 1.000 up", () => {
    expect(formatCompactStat(1000, "KM", "bs", 2)).toEqual({ value: "1.000", unit: "KM" });
    expect(formatCompactStat(1000.4, "KM", "bs", 2)).toEqual({ value: "1.000", unit: "KM" });
    expect(formatCompactStat(999.996, "KM", "bs", 2)).toEqual({ value: "1.000", unit: "KM" });
    expect(formatCompactStat(1250, "kg", "bs", 1)).toEqual({ value: "1.250", unit: "kg" });
    expect(formatCompactStat(9999, "kg", "bs", 1)).toEqual({ value: "9.999", unit: "kg" });
    expect(formatCompactStat(123456.78, "KM", "bs", 2)).toEqual({ value: "123.457", unit: "KM" });
  });

  it("shows weights from 10.000 kg up in tonnes with one decimal", () => {
    expect(formatCompactStat(10000, "kg", "bs", 1)).toEqual({ value: "10,0", unit: "t" });
    expect(formatCompactStat(12480, "kg", "bs", 1)).toEqual({ value: "12,5", unit: "t" });
    expect(formatCompactStat(9999.6, "kg", "bs", 1)).toEqual({ value: "10,0", unit: "t" });
  });

  it("uses the English separators in English", () => {
    expect(formatCompactStat(1000.4, "KM", "en", 2)).toEqual({ value: "1,000", unit: "KM" });
    expect(formatCompactStat(12480, "kg", "en", 1)).toEqual({ value: "12.5", unit: "t" });
  });
});
