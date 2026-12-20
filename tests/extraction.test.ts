import { describe, expect, it } from "vitest";
import { ExtractionResultSchema, type ExtractedProduct } from "@/lib/ai/extraction-schema";
import { groundExtraction } from "@/lib/ai/grounding";
import { normalizeAvailability, normalizeProduct } from "@/lib/comparison/normalize-product";
import { ProductSchema } from "@/types/product";

const base: ExtractedProduct = {
  name: "Chobani Plain Nonfat Greek Yogurt",
  brand: "Chobani",
  description: null,
  priceText: "$6.99",
  sizeText: "32 oz",
  imageUrl: "https://img.test/a.jpg",
  productUrl: "/store/products/29327-chobani",
  availabilityText: "In stock",
  rating: 4.7,
  reviewCount: 1200,
  storeName: null,
};

const source = JSON.stringify({
  name: "Chobani Plain Nonfat Greek Yogurt",
  brandName: "Chobani",
  size: "32 oz",
  price: { priceString: "$6.99" },
  image: "https://img.test/a.jpg",
  url: "/store/products/29327-chobani",
  availability: "In stock",
  rating: 4.7,
  reviewCount: 1200,
});

describe("extraction schema", () => {
  it("accepts a valid model response", () => {
    expect(ExtractionResultSchema.safeParse({ products: [base] }).success).toBe(true);
    expect(ExtractionResultSchema.safeParse({ products: [] }).success).toBe(true);
  });

  it("rejects responses missing fields or with wrong types", () => {
    const missing: Partial<ExtractedProduct> = { ...base };
    delete missing.priceText;
    expect(ExtractionResultSchema.safeParse({ products: [missing] }).success).toBe(false);
    expect(ExtractionResultSchema.safeParse({ products: [{ ...base, rating: "4.7" }] }).success).toBe(false);
    expect(ExtractionResultSchema.safeParse({ items: [] }).success).toBe(false);
  });

  it("normalized products must satisfy the public schema", () => {
    const p = normalizeProduct(base, {
      providerName: "Instacart",
      baseUrl: "https://www.instacart.com",
      sourceUrl: "https://www.instacart.com/store/s?k=chobani",
      query: "Chobani Greek Yogurt",
    })!;
    expect(ProductSchema.parse(p)).toMatchObject({
      price: 6.99,
      currency: "USD",
      unit: "oz",
      unitPrice: 0.2184,
      productUrl: "https://www.instacart.com/store/products/29327-chobani",
      availability: "available",
      storeName: "Instacart",
      relevant: true,
    });
  });

  it("public schema rejects invalid values", () => {
    const p = normalizeProduct(base, { providerName: "X", baseUrl: "https://x.test", sourceUrl: "https://x.test/s", query: "yogurt" })!;
    expect(ProductSchema.safeParse({ ...p, price: -1 }).success).toBe(false);
    expect(ProductSchema.safeParse({ ...p, productUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(ProductSchema.safeParse({ ...p, rating: 9 }).success).toBe(false);
  });

  it("drops non-http URLs and out-of-range ratings during normalization", () => {
    const p = normalizeProduct(
      { ...base, productUrl: "javascript:alert(1)", rating: 96 },
      { providerName: "X", baseUrl: "https://x.test", sourceUrl: "https://x.test/s", query: "yogurt" },
    )!;
    expect(p.productUrl).toBeNull();
    expect(p.rating).toBeNull();
  });
});

describe("grounding (hallucination guard)", () => {
  it("keeps values that appear in the source", () => {
    const r = groundExtraction([base], source);
    expect(r.kept).toEqual([base]);
    expect(r.nulledFields).toBe(0);
  });

  it("removes a price that is not in the source", () => {
    const r = groundExtraction([{ ...base, priceText: "$5.49" }], source);
    expect(r.kept[0].priceText).toBeNull();
    expect(r.nulledFields).toBe(1);
  });

  it("removes invented URLs, sizes and ratings", () => {
    const r = groundExtraction(
      [{ ...base, productUrl: "https://www.instacart.com/made-up", sizeText: "16 oz", rating: 4.2, reviewCount: 55 }],
      source,
    );
    expect(r.kept[0]).toMatchObject({ productUrl: null, sizeText: null, rating: null, reviewCount: null });
  });

  it("drops products whose name is not in the source", () => {
    const r = groundExtraction([{ ...base, name: "Oikos Triple Zero Mixed Berry" }], source);
    expect(r.kept).toHaveLength(0);
    expect(r.droppedProducts).toBe(1);
  });

  it("accepts a price stored as a number in embedded JSON", () => {
    const r = groundExtraction([{ ...base, priceText: "$5.90" }], '{"name":"Chobani Plain Nonfat Greek Yogurt","price":5.9}');
    expect(r.kept[0].priceText).toBe("$5.90");
  });
});

describe("availability", () => {
  it.each([
    ["In stock", "available"],
    ["IN_STOCK", "available"],
    ["Out of stock", "out_of_stock"],
    ["Only 2 left", "limited"],
    [null, "unknown"],
    ["Pickup today", "unknown"],
  ] as const)("%s -> %s", (text, expected) => {
    expect(normalizeAvailability(text)).toBe(expected);
  });
});
