/**
 * Deterministic package-size parsing. Converts free-text sizes such as
 * "32 oz", "5.3 oz, 4 Pack", "1 gal", "12 ct" or "1.5 dozen" into a quantity
 * in a base unit per dimension:
 *   weight -> ounces (oz), volume -> fluid ounces (fl oz), count -> items.
 */
export type Dimension = "weight" | "volume" | "count";

export interface ParsedSize {
  dimension: Dimension;
  /** Total quantity in the dimension's base unit (oz, fl oz or count). */
  baseQuantity: number;
  /** Number of units in a multipack (1 when not a multipack). */
  packCount: number;
  /** The quantity of one unit of a multipack, in the base unit. */
  perPackQuantity: number;
}

const WEIGHT_TO_OZ: Record<string, number> = {
  oz: 1,
  ounce: 1,
  ounces: 1,
  lb: 16,
  lbs: 16,
  pound: 16,
  pounds: 16,
  g: 1 / 28.349523125,
  gram: 1 / 28.349523125,
  grams: 1 / 28.349523125,
  kg: 1000 / 28.349523125,
  kilogram: 1000 / 28.349523125,
  kilograms: 1000 / 28.349523125,
};

const VOLUME_TO_FLOZ: Record<string, number> = {
  "fl oz": 1,
  "fluid ounce": 1,
  "fluid ounces": 1,
  gal: 128,
  gallon: 128,
  gallons: 128,
  "half gallon": 64,
  "half gal": 64,
  qt: 32,
  quart: 32,
  quarts: 32,
  pt: 16,
  pint: 16,
  pints: 16,
  l: 33.814022702,
  liter: 33.814022702,
  liters: 33.814022702,
  litre: 33.814022702,
  litres: 33.814022702,
  ml: 0.033814022702,
  milliliter: 0.033814022702,
  milliliters: 0.033814022702,
};

const NUM = String.raw`(\d+(?:\.\d+)?|\.\d+)`;
// Order matters: longer / more specific units first.
const UNIT_ALTERNATION = [
  "fl\\.?\\s*oz\\.?",
  "fluid\\s+ounces?",
  "half\\s+gal(?:lon)?",
  "gallons?",
  "gal",
  "quarts?",
  "qt",
  "pints?",
  "pt",
  "milliliters?",
  "ml",
  "liters?",
  "litres?",
  "l",
  "kilograms?",
  "kg",
  "grams?",
  "g",
  "pounds?",
  "lbs?",
  "ounces?",
  "oz",
].join("|");

const MEASURE_RE = new RegExp(`${NUM}\\s*-?\\s*(${UNIT_ALTERNATION})(?![a-z])`, "gi");
const PACK_BEFORE_RE = new RegExp(
  `(\\d+)\\s*(?:x|×|\\*|-?\\s*pack\\s*(?:of)?|pk|ct|count)?\\s*(?:-|of)?\\s*${NUM}\\s*-?\\s*(${UNIT_ALTERNATION})(?![a-z])`,
  "i",
);
// "ct"/"count" is deliberately absent: "12 ct, 24 oz" (eggs) is a total, not a multipack.
const PACK_COUNT_RE = /(\d+)\s*(?:-|\s)?(?:pack|pk|cups|bottles|cans|pouches|containers)\b|\bpack\s+of\s+(\d+)/i;
const COUNT_RE = /(\d+)\s*(?:-|\s)?(?:ct|count|eggs|each|pieces|pcs|pc)\b/i;
const DOZEN_RE = /(\d+(?:\.\d+)?|half|one|two)?\s*(?:-|\s)?dozen\b/i;

function normalizeUnit(raw: string): string {
  return raw.toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
}

function unitInfo(rawUnit: string): { dimension: "weight" | "volume"; factor: number } | null {
  const u = normalizeUnit(rawUnit);
  if (/^fl ?oz$/.test(u) || u.startsWith("fluid ounce")) return { dimension: "volume", factor: 1 };
  if (u in VOLUME_TO_FLOZ) return { dimension: "volume", factor: VOLUME_TO_FLOZ[u] };
  if (u in WEIGHT_TO_OZ) return { dimension: "weight", factor: WEIGHT_TO_OZ[u] };
  return null;
}

function parseCount(text: string): number | null {
  const dz = DOZEN_RE.exec(text);
  if (dz) {
    const word = (dz[1] ?? "1").toLowerCase();
    const n = word === "half" ? 0.5 : word === "one" ? 1 : word === "two" ? 2 : Number(word);
    if (n > 0) return Math.round(n * 12);
  }
  const c = COUNT_RE.exec(text);
  if (c) {
    const n = Number(c[1]);
    if (n > 0 && n < 10_000) return n;
  }
  return null;
}

export interface ParseSizeOptions {
  /** Prefer an item count over a weight when both are present (e.g. eggs). */
  preferCount?: boolean;
}

export function parseSize(text: string | null | undefined, opts: ParseSizeOptions = {}): ParsedSize | null {
  if (!text) return null;
  const t = text.replace(/[  ]/g, " ");

  const count = parseCount(t);
  if (opts.preferCount && count) {
    return { dimension: "count", baseQuantity: count, packCount: 1, perPackQuantity: count };
  }

  // "6 x 5.3 oz", "4 pk 5.3 oz", "12 - 16.9 fl oz"
  const before = PACK_BEFORE_RE.exec(t);
  if (before) {
    const pack = Number(before[1]);
    const qty = Number(before[2]);
    const info = unitInfo(before[3]);
    const explicitPack = /x|×|\*|pack|pk|ct|count|-/i.test(before[0].slice(before[1].length, before[0].indexOf(before[2], before[1].length)));
    if (info && pack > 1 && pack <= 100 && qty > 0 && explicitPack) {
      const per = qty * info.factor;
      return { dimension: info.dimension, baseQuantity: round(per * pack), packCount: pack, perPackQuantity: round(per) };
    }
  }

  const measures = [...t.matchAll(MEASURE_RE)]
    .map((m) => ({ qty: Number(m[1]), info: unitInfo(m[2]) }))
    .filter((m): m is { qty: number; info: NonNullable<ReturnType<typeof unitInfo>> } => !!m.info && m.qty > 0);

  if (measures.length > 0) {
    // Prefer volume when "fl oz" is present, otherwise the first measure.
    const m = measures.find((x) => x.info.dimension === "volume") ?? measures[0];
    const per = m.qty * m.info.factor;
    // "5.3 oz, 4 Pack" / "7 fl oz 4 Pack"
    const packMatch = PACK_COUNT_RE.exec(t);
    const pack = packMatch ? Number(packMatch[1] ?? packMatch[2]) : 1;
    const packCount = pack > 1 && pack <= 100 ? pack : 1;
    return {
      dimension: m.info.dimension,
      baseQuantity: round(per * packCount),
      packCount,
      perPackQuantity: round(per),
    };
  }

  if (count) return { dimension: "count", baseQuantity: count, packCount: 1, perPackQuantity: count };
  return null;
}

function round(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}
