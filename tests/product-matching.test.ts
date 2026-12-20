import { describe, expect, it } from "vitest";
import { compareProducts } from "@/lib/comparison/compare";
import { groupComparable, isRelevant } from "@/lib/comparison/match-products";
import { normalizeProduct } from "@/lib/comparison/normalize-product";
import { equivalenceKey, extractAttributes } from "@/lib/comparison/product-attributes";
import type { ExtractedProduct } from "@/lib/ai/extraction-schema";
import type { Product } from "@/types/product";
import type { ProviderId } from "@/types/provider";

function product(name: string, priceText: string | null, sizeText: string | null, query: string, extra: Partial<ExtractedProduct> = {}): Product {
  const p = normalizeProduct(
    {
      name,
      brand: null,
      description: null,
      priceText,
      sizeText,
      imageUrl: null,
      productUrl: `/p/${encodeURIComponent(name)}`,
      availabilityText: "In stock",
      rating: null,
      reviewCount: null,
      storeName: null,
      ...extra,
    },
    { providerName: "Test", baseUrl: "https://store.test", sourceUrl: "https://store.test/s", query },
  );
  if (!p) throw new Error("normalize failed");
  return p;
}

describe("product attributes", () => {
  it("does not treat 93/7 and 80/20 ground beef as equivalent", () => {
    const a = extractAttributes("Ground Beef 93% Lean 7% Fat, 1 lb");
    const b = extractAttributes("80/20 Ground Beef 1 lb");
    expect(a.leanRatio).toBe("93/7");
    expect(b.leanRatio).toBe("80/20");
    expect(equivalenceKey(a)).not.toBe(equivalenceKey(b));
  });

  it("distinguishes fat level and flavor for yogurt", () => {
    const plainNonfat = extractAttributes("Chobani Plain Nonfat Greek Yogurt");
    const plainWhole = extractAttributes("Chobani Plain Whole Milk Greek Yogurt");
    const vanillaNonfat = extractAttributes("Chobani Non-Fat Greek Yogurt Vanilla");
    expect(plainNonfat).toMatchObject({ fatLevel: "nonfat", flavor: "plain" });
    expect(plainWhole.fatLevel).toBe("whole");
    expect(vanillaNonfat.flavor).toBe("vanilla");
    expect(new Set([plainNonfat, plainWhole, vanillaNonfat].map(equivalenceKey)).size).toBe(3);
  });

  it("recognizes egg grade and style", () => {
    expect(extractAttributes("Cage Free Large Brown Eggs, 12 ct")).toMatchObject({ eggGrade: "large", eggStyle: "cage free" });
  });
});

describe("relevance", () => {
  it("matches products covering the query terms", () => {
    expect(isRelevant("Chobani Plain Nonfat Greek Yogurt 32 oz", "Chobani Greek Yogurt")).toBe(true);
    expect(isRelevant("Fage Total Greek Yogurt", "Chobani Greek Yogurt")).toBe(false);
    expect(isRelevant("Grade A Large Eggs", "eggs")).toBe(true);
  });

  it("requires specific attributes from the query", () => {
    expect(isRelevant("80/20 Ground Beef", "ground beef 93/7")).toBe(false);
    expect(isRelevant("93% Lean 7% Fat Ground Beef", "ground beef 93/7")).toBe(true);
  });
});

describe("comparison", () => {
  const q = "Chobani Greek Yogurt";
  const ref = (provider: ProviderId, p: Product) => ({ provider, product: p });

  it("declares no winner when products are not equivalent across stores", () => {
    const summary = compareProducts([
      ref("walmart", product("Chobani Plain Nonfat Greek Yogurt", "$5.97", "32 oz", q)),
      ref("instacart", product("Chobani Vanilla Whole Milk Greek Yogurt", "$6.49", "32 oz", q)),
    ]);
    expect(summary.cheapestEquivalent).toBeNull();
    expect(summary.bestDeal).toBeNull();
    expect(summary.cheapestOverall?.provider).toBe("walmart");
    expect(summary.notes.join(" ")).toMatch(/no cross-store winner/i);
  });

  it("compares equivalent products by unit price, not sticker price", () => {
    const summary = compareProducts([
      // Cheaper sticker price, but smaller: $1.79 / 5.3 oz = $0.338/oz
      ref("walmart", product("Chobani Plain Nonfat Greek Yogurt", "$1.79", "5.3 oz", q)),
      // $6.99 / 32 oz = $0.218/oz
      ref("instacart", product("Chobani Plain Nonfat Greek Yogurt", "$6.99", "32 oz", q)),
    ]);
    expect(summary.cheapestOverall?.provider).toBe("walmart");
    expect(summary.cheapestOverall?.note).toMatch(/sizes differ/i);
    expect(summary.cheapestEquivalent?.provider).toBe("instacart");
    expect(summary.cheapestEquivalent?.unitPrice).toBeCloseTo(0.2184, 4);
    expect(summary.bestDeal?.provider).toBe("instacart");
  });

  it("skips out-of-stock products for the best deal", () => {
    const summary = compareProducts([
      ref("walmart", product("Chobani Plain Nonfat Greek Yogurt", "$4.00", "32 oz", q, { availabilityText: "Out of stock" })),
      ref("kroger", product("Chobani Plain Nonfat Greek Yogurt", "$6.00", "32 oz", q)),
    ]);
    expect(summary.cheapestEquivalent?.provider).toBe("walmart");
    expect(summary.bestDeal?.provider).toBe("kroger");
  });

  it("compares per-lb and per-package meat prices in the same unit", () => {
    const beef = "ground beef 93/7";
    const groups = groupComparable([
      ref("kroger", product("93% Lean 7% Fat Ground Beef", "$6.99/lb", null, beef)),
      ref("walmart", product("93/7 Ground Beef", "$12.48", "2 lb", beef)),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].unit).toBe("lb");
    expect(groups[0].items.map((i) => [i.provider, i.unitPrice])).toEqual([
      ["walmart", 6.24],
      ["kroger", 6.99],
    ]);
  });

  it("excludes irrelevant and unpriced products", () => {
    const groups = groupComparable([
      ref("walmart", product("Fage Total Greek Yogurt", "$5.00", "32 oz", q)),
      ref("target", product("Chobani Plain Nonfat Greek Yogurt", null, "32 oz", q)),
    ]);
    expect(groups).toHaveLength(0);
  });
});
