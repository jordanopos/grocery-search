import { describe, expect, it } from "vitest";
import { calculateUnitPrice, parsePrice, unitPriceIn } from "@/lib/comparison/calculate-unit-price";
import { parseSize } from "@/lib/comparison/parse-size";

describe("parseSize", () => {
  it.each([
    ["32 oz", "weight", 32, 1],
    ["5.3 oz, 4 Pack", "weight", 21.2, 4],
    ["Chobani Greek Yogurt 5.3 oz Cup, 4 Pack", "weight", 21.2, 4],
    ["6 x 5.3 oz", "weight", 31.8, 6],
    ["2 lb", "weight", 32, 1],
    ["1 lbs", "weight", 16, 1],
    ["454 g", "weight", 16.0141, 1],
    ["1 gal", "volume", 128, 1],
    ["Half Gallon", null, null, null],
    ["64 fl oz", "volume", 64, 1],
    ["7 fl oz 4 Pack", "volume", 28, 4],
    ["12 - 16.9 fl oz", "volume", 202.8, 12],
    ["1 L", "volume", 33.814, 1],
    ["12 ct", "count", 12, 1],
    ["18 count", "count", 18, 1],
    ["1 dozen", "count", 12, 1],
  ] as const)("%s", (text, dim, qty, pack) => {
    const r = parseSize(text);
    if (dim === null) {
      // "Half Gallon" has no number; we don't guess one.
      expect(r?.baseQuantity ?? null).toBeNull();
      return;
    }
    expect(r?.dimension).toBe(dim);
    expect(r?.baseQuantity).toBeCloseTo(qty!, 3);
    expect(r?.packCount).toBe(pack);
  });

  it("prefers the count for eggs when both count and weight are present", () => {
    expect(parseSize("Large Eggs, 12 ct, 24 oz", { preferCount: true })).toMatchObject({ dimension: "count", baseQuantity: 12 });
    expect(parseSize("Large Eggs, 12 ct, 24 oz")).toMatchObject({ dimension: "weight", baseQuantity: 24 });
  });

  it("returns null when there is no size", () => {
    expect(parseSize("Chobani Greek Yogurt")).toBeNull();
    expect(parseSize(null)).toBeNull();
  });
});

describe("parsePrice", () => {
  it.each([
    ["$5.97", 5.97, null],
    ["5.97", 5.97, null],
    ["$1,299.00", 1299, null],
    ["99¢", 0.99, null],
    ["2 for $5", 2.5, null],
    ["$5.47/lb", 5.47, "lb"],
    ["$5.47 per lb", 5.47, "lb"],
  ] as const)("%s", (text, price, perUnit) => {
    expect(parsePrice(text)).toEqual({ price, perUnit });
  });

  it("refuses ambiguous or missing prices", () => {
    expect(parsePrice("$3.99 - $5.99")).toBeNull();
    expect(parsePrice("See price in cart")).toBeNull();
    expect(parsePrice("")).toBeNull();
    expect(parsePrice(null)).toBeNull();
  });
});

describe("calculateUnitPrice", () => {
  it("yogurt: price per oz", () => {
    const r = calculateUnitPrice(parsePrice("$5.97"), parseSize("32 oz"));
    expect(r).toEqual({ unitPrice: 0.1866, unit: "oz", quantity: 32 });
  });

  it("ground beef by package: price per lb", () => {
    const r = calculateUnitPrice(parsePrice("$12.48"), parseSize("2 lb"), { meatOrProduce: true });
    expect(r).toEqual({ unitPrice: 6.24, unit: "lb", quantity: 2 });
  });

  it("ground beef sold by weight: the quoted price is the unit price", () => {
    const r = calculateUnitPrice(parsePrice("$5.47/lb"), null, { meatOrProduce: true });
    expect(r).toEqual({ unitPrice: 5.47, unit: "lb", quantity: null });
  });

  it("eggs: price per egg", () => {
    const r = calculateUnitPrice(parsePrice("$3.79"), parseSize("12 ct", { preferCount: true }));
    expect(r).toEqual({ unitPrice: 0.3158, unit: "count", quantity: 12 });
  });

  it("multipack uses total quantity", () => {
    const r = calculateUnitPrice(parsePrice("$4.48"), parseSize("5.3 oz, 4 Pack"));
    expect(r?.unitPrice).toBeCloseTo(4.48 / 21.2, 4);
  });

  it("returns null without a price or size", () => {
    expect(calculateUnitPrice(null, parseSize("32 oz"))).toBeNull();
    expect(calculateUnitPrice(parsePrice("$5"), null)).toBeNull();
  });

  it("converts between lb and oz but not across dimensions", () => {
    expect(unitPriceIn("oz", 16, "lb")).toBe(1);
    expect(unitPriceIn("lb", 0.5, "oz")).toBe(8);
    expect(unitPriceIn("count", 1, "oz")).toBeNull();
  });
});
