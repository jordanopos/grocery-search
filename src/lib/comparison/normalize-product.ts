import { createHash } from "node:crypto";
import { ProductSchema, type Availability, type Product } from "@/types/product";
import type { ExtractedProduct } from "@/lib/ai/extraction-schema";
import { calculateUnitPrice, parsePrice } from "./calculate-unit-price";
import { parseSize } from "./parse-size";
import { isEggProduct, isMeatOrProduce } from "./product-attributes";
import { isRelevant } from "./match-products";

export interface NormalizeContext {
  providerName: string;
  /** Used to resolve relative product and image URLs. */
  baseUrl: string;
  sourceUrl: string;
  query: string;
}

/**
 * Turns an extracted (and grounded) product into the normalized schema.
 * Numbers are parsed and unit prices calculated here, in code.
 * Returns null if the product cannot be represented validly.
 */
export function normalizeProduct(p: ExtractedProduct, ctx: NormalizeContext): Product | null {
  const name = p.name.replace(/\s+/g, " ").trim();
  if (!name) return null;

  const sizeText = p.sizeText?.trim() || null;
  const text = `${name} ${sizeText ?? ""}`;
  const price = parsePrice(p.priceText);
  // Size comes from the size field, or from the name ("... 32 oz Tub").
  const size = parseSize(sizeText, { preferCount: isEggProduct(name) }) ?? parseSize(name, { preferCount: isEggProduct(name) });
  const unit = calculateUnitPrice(price, size, { meatOrProduce: isMeatOrProduce(text) });

  const product: Product = {
    id: productId(ctx.providerName, p.productUrl, name, sizeText),
    name,
    brand: p.brand?.trim() || null,
    description: p.description?.trim() || null,
    // For per-weight items ("$5.47/lb") this is the per-lb price; `size` says so.
    price: price ? price.price : null,
    currency: price ? "USD" : null,
    size: sizeText ?? (size ? describeSize(size) : price?.perUnit ? `per ${price.perUnit}` : null),
    unitPrice: unit?.unitPrice ?? null,
    unit: unit?.unit ?? null,
    quantity: unit?.quantity ?? null,
    imageUrl: absoluteUrl(p.imageUrl, ctx.baseUrl),
    productUrl: absoluteUrl(p.productUrl, ctx.baseUrl),
    availability: normalizeAvailability(p.availabilityText),
    rating: p.rating !== null && p.rating >= 0 && p.rating <= 5 ? p.rating : null,
    reviewCount: p.reviewCount !== null && Number.isInteger(p.reviewCount) && p.reviewCount >= 0 ? p.reviewCount : null,
    storeName: p.storeName?.trim() || ctx.providerName,
    sourceUrl: ctx.sourceUrl,
    relevant: isRelevant(name, ctx.query),
  };
  const parsed = ProductSchema.safeParse(product);
  return parsed.success ? parsed.data : null;
}

/** Readable size for products whose size was parsed from the name. */
function describeSize(s: NonNullable<ReturnType<typeof parseSize>>): string {
  const unit = s.dimension === "volume" ? "fl oz" : s.dimension === "weight" ? "oz" : "ct";
  const per = `${+s.perPackQuantity.toFixed(2)} ${unit}`;
  return s.packCount > 1 ? `${s.packCount} × ${per}` : per;
}

export function normalizeAvailability(text: string | null | undefined): Availability {
  if (!text) return "unknown";
  const t = text.toLowerCase();
  if (/out[_ -]?of[_ -]?stock|unavailable|sold out|not available|not_available/.test(t)) return "out_of_stock";
  if (/limited|low[_ -]?stock|few left|only \d+ left/.test(t)) return "limited";
  if (/in[_ -]?stock|available|in_stock|add to cart|true/.test(t)) return "available";
  return "unknown";
}

export function absoluteUrl(url: string | null | undefined, base: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim(), base);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function productId(provider: string, url: string | null, name: string, size: string | null): string {
  return createHash("sha1")
    .update(`${provider}|${url ?? ""}|${name}|${size ?? ""}`)
    .digest("hex")
    .slice(0, 16);
}
