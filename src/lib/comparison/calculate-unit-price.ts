import type { Unit } from "@/types/product";
import type { Dimension, ParsedSize } from "./parse-size";

/**
 * Parses a displayed price string into a number. Returns null for anything
 * ambiguous (ranges, missing digits). Handles "$5.97", "5.97", "$1,299.00",
 * "99¢", "2 for $5" (=> 2.50 each) and per-weight prices ("$5.47/lb").
 */
export interface ParsedPrice {
  price: number;
  /** Set when the price is quoted per weight unit, e.g. "$5.47/lb". */
  perUnit: "lb" | "oz" | null;
}

export function parsePrice(text: string | number | null | undefined): ParsedPrice | null {
  if (text === null || text === undefined) return null;
  if (typeof text === "number") return Number.isFinite(text) && text >= 0 ? { price: round2(text), perUnit: null } : null;
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return null;
  // Ranges like "$3.99 - $5.99" are ambiguous: no single price.
  if (/\$\s*\d[\d,.]*\s*[-–]\s*\$?\s*\d/.test(t)) return null;

  const perUnitMatch = /(?:\/|\bper\s+|\s)(lb|lbs|pound|oz|ounce)\b/i.exec(t);
  const perUnit = perUnitMatch ? (/^o/i.test(perUnitMatch[1]) ? "oz" : "lb") : null;

  const multi = /(\d+)\s*(?:for|\/)\s*\$\s*(\d[\d,]*(?:\.\d{1,2})?)/i.exec(t);
  if (multi) {
    const n = Number(multi[1]);
    const total = Number(multi[2].replace(/,/g, ""));
    if (n > 0 && total >= 0) return { price: round2(total / n), perUnit: null };
  }

  const cents = /^(\d{1,3})\s*¢/.exec(t);
  if (cents) return { price: round2(Number(cents[1]) / 100), perUnit };

  const m = /\$?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/.exec(t);
  if (!m) return null;
  const price = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(price)) return null;
  return { price: round2(price), perUnit };
}

/** The unit a dimension is compared in. Weight uses lb for meat and produce. */
export function displayUnitFor(dimension: Dimension, meatOrProduce: boolean): Unit {
  if (dimension === "volume") return "fl oz";
  if (dimension === "count") return "count";
  return meatOrProduce ? "lb" : "oz";
}

/** Converts a base quantity (oz / fl oz / count) into the display unit. */
export function quantityIn(unit: Unit, baseQuantity: number): number {
  return unit === "lb" ? baseQuantity / 16 : baseQuantity;
}

export interface UnitPriceResult {
  unitPrice: number;
  unit: Unit;
  quantity: number | null;
}

/**
 * Price per unit, computed in code. For per-weight prices ("$5.47/lb") the
 * quoted price already is the unit price.
 */
export function calculateUnitPrice(
  price: ParsedPrice | null,
  size: ParsedSize | null,
  opts: { meatOrProduce?: boolean } = {},
): UnitPriceResult | null {
  if (!price) return null;
  if (price.perUnit) {
    const unit: Unit = price.perUnit;
    return { unitPrice: round4(price.price), unit, quantity: null };
  }
  if (!size || size.baseQuantity <= 0) return null;
  const unit = displayUnitFor(size.dimension, !!opts.meatOrProduce);
  const qty = quantityIn(unit, size.baseQuantity);
  if (qty <= 0) return null;
  return { unitPrice: round4(price.price / qty), unit, quantity: round4(qty) };
}

/** Converts a unit price to a common unit so lb and oz prices compare correctly. */
export function unitPriceIn(target: Unit, unitPrice: number, unit: Unit): number | null {
  if (target === unit) return unitPrice;
  if (target === "oz" && unit === "lb") return unitPrice / 16;
  if (target === "lb" && unit === "oz") return unitPrice * 16;
  return null;
}

export function dimensionOf(unit: Unit): Dimension {
  return unit === "fl oz" ? "volume" : unit === "count" ? "count" : "weight";
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}
function round4(n: number) {
  return Math.round(n * 10_000) / 10_000;
}
