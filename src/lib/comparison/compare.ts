import type { Product, Unit } from "@/types/product";
import type { ProviderId } from "@/types/provider";
import { groupComparable, type ComparableGroup, type ProductRef } from "./match-products";

export interface Highlight {
  provider: ProviderId;
  productId: string;
  productName: string;
  price: number | null;
  unitPrice: number | null;
  unit: Unit | null;
  note: string;
}

export interface ComparisonSummary {
  /** Lowest sticker price among relevant products. Sizes may differ. */
  cheapestOverall: Highlight | null;
  /** Lowest unit price within the largest comparable group. */
  cheapestUnitPrice: Highlight | null;
  /** Lowest unit price among equivalent products sold by 2+ providers. */
  cheapestEquivalent: Highlight | null;
  /** Cheapest equivalent product that is not out of stock. */
  bestDeal: Highlight | null;
  groups: {
    key: string;
    label: string;
    unit: Unit;
    providerCount: number;
    items: { provider: ProviderId; productId: string; unitPrice: number }[];
  }[];
  notes: string[];
}

function highlight(provider: ProviderId, p: Product, note: string, unitPrice?: number, unit?: Unit): Highlight {
  return {
    provider,
    productId: p.id,
    productName: p.name,
    price: p.price,
    unitPrice: unitPrice ?? p.unitPrice,
    unit: unit ?? p.unit,
    note,
  };
}

/**
 * Builds the comparison. A winner is only declared between equivalent
 * products (same attributes and measurement dimension) from at least two
 * providers; otherwise the related highlights are null and a note explains why.
 */
export function compareProducts(refs: ProductRef[]): ComparisonSummary {
  const notes: string[] = [];
  const relevant = refs.filter((r) => r.product.relevant && r.product.price !== null);
  const groups = groupComparable(refs);

  let cheapestOverall: Highlight | null = null;
  if (relevant.length > 0) {
    const best = [...relevant].sort((a, b) => a.product.price! - b.product.price!)[0];
    const sizes = new Set(relevant.map((r) => r.product.size ?? "?"));
    cheapestOverall = highlight(
      best.provider,
      best.product,
      sizes.size > 1 ? "Lowest sticker price. Package sizes differ, so compare unit prices too." : "Lowest price.",
    );
  } else {
    notes.push("No priced products matched the search.");
  }

  const main: ComparableGroup | undefined = groups[0];
  const cheapestUnitPrice = main
    ? highlight(main.items[0].provider, main.items[0].product, `Lowest price per ${main.unit} (${main.label}).`, main.items[0].unitPrice, main.unit)
    : null;

  const crossProvider = groups.filter((g) => g.providerCount >= 2);
  let cheapestEquivalent: Highlight | null = null;
  let bestDeal: Highlight | null = null;
  if (crossProvider.length === 0) {
    if (groups.length > 0) {
      notes.push("No equivalent product was found at more than one store, so no cross-store winner is declared.");
    }
  } else {
    const g = crossProvider[0];
    cheapestEquivalent = highlight(
      g.items[0].provider,
      g.items[0].product,
      `Cheapest per ${g.unit} among equivalent products (${g.label}) at ${g.providerCount} stores.`,
      g.items[0].unitPrice,
      g.unit,
    );
    for (const cand of crossProvider) {
      const inStock = cand.items.find((i) => i.product.availability !== "out_of_stock");
      if (inStock) {
        bestDeal = highlight(
          inStock.provider,
          inStock.product,
          `Best available value per ${cand.unit} for ${cand.label.toLowerCase()} products.`,
          inStock.unitPrice,
          cand.unit,
        );
        break;
      }
    }
  }

  return {
    cheapestOverall,
    cheapestUnitPrice,
    cheapestEquivalent,
    bestDeal,
    groups: groups.map((g) => ({
      key: g.key,
      label: g.label,
      unit: g.unit,
      providerCount: g.providerCount,
      items: g.items.map((i) => ({ provider: i.provider, productId: i.product.id, unitPrice: i.unitPrice })),
    })),
    notes,
  };
}
