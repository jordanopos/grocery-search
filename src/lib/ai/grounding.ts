import type { ExtractedProduct } from "./extraction-schema";

/**
 * Checks every value the model returned against the source it was given.
 * Structured output guarantees the shape of the answer, not that the values
 * are true, so anything that cannot be found in the source is removed:
 *  - products whose name is not in the source are dropped,
 *  - prices, sizes, URLs, ratings and review counts that are not in the
 *    source are set to null.
 */
export interface GroundingReport {
  kept: ExtractedProduct[];
  droppedProducts: number;
  nulledFields: number;
}

export function groundExtraction(products: ExtractedProduct[], source: string): GroundingReport {
  const src = normalize(source);
  const srcDecoded = normalize(safeDecode(source));
  const inSource = (v: string) => {
    const n = normalize(v);
    return n.length > 0 && (src.includes(n) || srcDecoded.includes(n));
  };

  let droppedProducts = 0;
  let nulledFields = 0;
  const kept: ExtractedProduct[] = [];

  for (const p of products) {
    if (!nameGrounded(p.name, src)) {
      droppedProducts++;
      continue;
    }
    const out: ExtractedProduct = { ...p };
    const check = <K extends keyof ExtractedProduct>(key: K, ok: boolean) => {
      if (out[key] !== null && !ok) {
        out[key] = null as ExtractedProduct[K];
        nulledFields++;
      }
    };
    check("priceText", out.priceText === null || priceGrounded(out.priceText, src));
    check("sizeText", out.sizeText === null || inSource(out.sizeText));
    check("imageUrl", out.imageUrl === null || urlGrounded(out.imageUrl, src, srcDecoded));
    check("productUrl", out.productUrl === null || urlGrounded(out.productUrl, src, srcDecoded));
    check("brand", out.brand === null || inSource(out.brand));
    check("rating", out.rating === null || numberGrounded(out.rating, src));
    check("reviewCount", out.reviewCount === null || numberGrounded(out.reviewCount, src));
    check("availabilityText", out.availabilityText === null || inSource(out.availabilityText));
    check("storeName", out.storeName === null || inSource(out.storeName));
    check("description", out.description === null || inSource(out.description.slice(0, 40)));
    kept.push(out);
  }
  return { kept, droppedProducts, nulledFields };
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/\\u0026/g, "&")
    .replace(/&amp;/g, "&")
    .replace(/\\\//g, "/")
    .replace(/[\s ]+/g, " ")
    .trim();
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** At least 80% of the name's words must appear in the source. */
function nameGrounded(name: string, src: string): boolean {
  const n = normalize(name);
  if (src.includes(n)) return true;
  const words = n.split(/[^a-z0-9%]+/).filter((w) => w.length > 1);
  if (words.length === 0) return false;
  const hits = words.filter((w) => src.includes(w)).length;
  return hits / words.length >= 0.8;
}

/** The numeric part of the price (e.g. "6.99") must appear in the source. */
function priceGrounded(priceText: string, src: string): boolean {
  const nums = priceText.match(/\d[\d,]*(?:\.\d+)?/g);
  if (!nums) return false;
  return nums.every((n) => {
    const plain = n.replace(/,/g, "");
    if (src.includes(n.toLowerCase()) || src.includes(plain)) return true;
    // Embedded JSON may hold 6.9 for "$6.90" or 6 for "$6.00".
    const num = Number(plain);
    return new RegExp(`(^|[^\\d.])${escapeRe(String(num))}([^\\d]|$)`).test(src);
  });
}

function numberGrounded(n: number, src: string): boolean {
  return new RegExp(`(^|[^\\d.])${escapeRe(String(n))}([^\\d]|$)`).test(src);
}

function urlGrounded(url: string, src: string, srcDecoded: string): boolean {
  const u = normalize(url);
  if (src.includes(u) || srcDecoded.includes(u)) return true;
  try {
    const parsed = new URL(url);
    const path = normalize(parsed.pathname + parsed.search);
    return path.length > 4 && (src.includes(path) || srcDecoded.includes(path));
  } catch {
    return false;
  }
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
