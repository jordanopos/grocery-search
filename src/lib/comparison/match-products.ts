import type { Product, Unit } from "@/types/product";
import type { ProviderId } from "@/types/provider";
import { dimensionOf, unitPriceIn } from "./calculate-unit-price";
import { describeAttributes, equivalenceKey, extractAttributes } from "./product-attributes";

const STOPWORDS = new Set(["the", "and", "of", "a", "an", "for", "with", "in", "fresh"]);

function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/(\d+)\s*\/\s*(\d+)/g, "$1/$2")
    .split(/[^a-z0-9%/]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

function stem(t: string): string {
  return t.replace(/(ies)$/, "y").replace(/(es|s)$/, "");
}

/**
 * A product is relevant when it covers most of the search terms. Specific
 * terms like "93/7" or "organic" in the query must match.
 */
export function isRelevant(name: string, query: string): boolean {
  // Ratios like "93/7" are checked as attributes below, not as words.
  const q = tokens(query)
    .filter((t) => !/^\d+\/\d+$/.test(t) && !/^\d+%$/.test(t))
    .map(stem);
  if (q.length === 0) return true;
  const n = new Set(tokens(name).map(stem));
  const nameStr = [...n].join(" ");
  const hits = q.filter((t) => n.has(t) || nameStr.includes(t)).length;

  const qa = extractAttributes(query);
  const na = extractAttributes(name);
  if (qa.leanRatio && qa.leanRatio !== na.leanRatio) return false;
  if (qa.organic && !na.organic) return false;
  if (qa.fatLevel && na.fatLevel && qa.fatLevel !== na.fatLevel) return false;

  // Short queries ("Chobani Greek Yogurt") need every word, so a different
  // brand doesn't match; longer queries tolerate one or two missing words.
  return q.length <= 3 ? hits === q.length : hits / q.length >= 0.75;
}

export interface ProductRef {
  provider: ProviderId;
  product: Product;
}

export interface ComparableGroup {
  key: string;
  label: string;
  unit: Unit;
  /** Sorted by unit price ascending (in `unit`). */
  items: { provider: ProviderId; product: Product; unitPrice: number }[];
  providerCount: number;
}

/**
 * Groups relevant, priced products into sets that can be compared fairly:
 * same measurement dimension and the same defining attributes (lean ratio,
 * fat level, flavor, organic, egg grade...). Sizes may differ; comparison
 * within a group uses unit price.
 */
export function groupComparable(refs: ProductRef[]): ComparableGroup[] {
  const groups = new Map<string, { label: string; unit: Unit; items: ComparableGroup["items"] }>();
  for (const { provider, product } of refs) {
    if (!product.relevant || product.unitPrice === null || product.unit === null) continue;
    const attrs = extractAttributes(`${product.name} ${product.size ?? ""}`);
    const dim = dimensionOf(product.unit);
    const key = `${dim}#${equivalenceKey(attrs)}`;
    let g = groups.get(key);
    if (!g) {
      g = { label: describeAttributes(attrs), unit: product.unit, items: [] };
      groups.set(key, g);
    }
    const up = unitPriceIn(g.unit, product.unitPrice, product.unit);
    if (up === null) continue;
    g.items.push({ provider, product, unitPrice: Math.round(up * 10_000) / 10_000 });
  }
  return [...groups.entries()]
    .map(([key, g]) => ({
      key,
      label: g.label,
      unit: g.unit,
      items: g.items.sort((a, b) => a.unitPrice - b.unitPrice),
      providerCount: new Set(g.items.map((i) => i.provider)).size,
    }))
    .sort((a, b) => b.providerCount - a.providerCount || b.items.length - a.items.length);
}

/** Two sizes are "similar" when within 25% of each other. */
export function similarSize(a: number | null, b: number | null): boolean {
  if (!a || !b) return false;
  return Math.abs(a - b) / Math.max(a, b) <= 0.25;
}
