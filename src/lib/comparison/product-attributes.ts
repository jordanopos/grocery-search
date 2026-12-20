/**
 * Extracts the attributes that decide whether two grocery products are
 * equivalent. Two products with different values for any of these are not
 * compared head to head (e.g. 93/7 vs 80/20 ground beef, nonfat vs whole milk
 * yogurt, plain vs vanilla).
 */
export interface ProductAttributes {
  leanRatio: string | null; // "93/7"
  fatLevel: "nonfat" | "lowfat" | "whole" | "2%" | "1%" | "reduced fat" | null;
  flavor: string | null;
  organic: boolean;
  eggGrade: string | null; // "large", "extra large", "jumbo", "medium"
  eggStyle: string | null; // "cage free", "free range", "pasture raised"
  boneless: boolean | null;
  skinless: boolean | null;
  lactoseFree: boolean;
}

const FLAVORS = [
  "mixed berry",
  "black cherry",
  "key lime",
  "strawberry banana",
  "strawberry",
  "blueberry",
  "raspberry",
  "peach",
  "vanilla",
  "honey",
  "mango",
  "cherry",
  "lemon",
  "coconut",
  "chocolate",
  "pineapple",
  "plain",
];

export function extractAttributes(text: string): ProductAttributes {
  const t = text.toLowerCase().replace(/[‐-―]/g, "-");

  const ratio = /\b(\d{2})\s*(?:%\s*lean\s*)?[/\\:]\s*(\d{1,2})\s*%?/.exec(t);
  const leanPct = /\b(\d{2})\s*%\s*lean\b/.exec(t);
  let leanRatio: string | null = null;
  if (ratio && Number(ratio[1]) + Number(ratio[2]) === 100) leanRatio = `${ratio[1]}/${ratio[2]}`;
  else if (leanPct) leanRatio = `${leanPct[1]}/${100 - Number(leanPct[1])}`;

  let fatLevel: ProductAttributes["fatLevel"] = null;
  if (/\b(non-?fat|fat[- ]free|0\s*%\s*(milk)?\s*fat|skim)\b/.test(t)) fatLevel = "nonfat";
  else if (/\b2\s*%/.test(t)) fatLevel = "2%";
  else if (/\b1\s*%/.test(t)) fatLevel = "1%";
  else if (/\breduced[- ]fat\b/.test(t)) fatLevel = "reduced fat";
  else if (/\b(low-?fat|lowfat|light)\b/.test(t)) fatLevel = "lowfat";
  else if (/\bwhole\s*(milk)?\b/.test(t)) fatLevel = "whole";

  const flavor = FLAVORS.find((f) => new RegExp(`\\b${f}\\b`).test(t)) ?? null;

  let eggGrade: string | null = null;
  if (/\begg/.test(t)) {
    if (/\bextra[- ]large\b|\bxl\b/.test(t)) eggGrade = "extra large";
    else if (/\bjumbo\b/.test(t)) eggGrade = "jumbo";
    else if (/\blarge\b/.test(t)) eggGrade = "large";
    else if (/\bmedium\b/.test(t)) eggGrade = "medium";
  }
  const eggStyle = /\bpasture[- ]raised\b/.test(t)
    ? "pasture raised"
    : /\bfree[- ]range\b/.test(t)
      ? "free range"
      : /\bcage[- ]free\b/.test(t)
        ? "cage free"
        : null;

  return {
    leanRatio,
    fatLevel,
    flavor,
    organic: /\borganic\b/.test(t),
    eggGrade,
    eggStyle,
    boneless: /\bboneless\b/.test(t) ? true : /\bbone[- ]in\b/.test(t) ? false : null,
    skinless: /\bskinless\b/.test(t) ? true : /\bskin[- ]on\b/.test(t) ? false : null,
    lactoseFree: /\blactose[- ]free\b/.test(t),
  };
}

/** A stable key: products sharing it are considered equivalent. */
export function equivalenceKey(a: ProductAttributes): string {
  return [
    a.leanRatio ?? "-",
    a.fatLevel ?? "-",
    a.flavor ?? "-",
    a.organic ? "organic" : "-",
    a.eggGrade ?? "-",
    a.eggStyle ?? "-",
    a.boneless === null ? "-" : a.boneless ? "boneless" : "bone-in",
    a.skinless === null ? "-" : a.skinless ? "skinless" : "skin-on",
    a.lactoseFree ? "lactose-free" : "-",
  ].join("|");
}

/** Human-readable label for a group of equivalent products. */
export function describeAttributes(a: ProductAttributes): string {
  const parts = [
    a.organic ? "Organic" : null,
    a.leanRatio ? `${a.leanRatio} lean` : null,
    a.fatLevel,
    a.flavor,
    a.eggGrade,
    a.eggStyle,
    a.boneless ? "boneless" : a.boneless === false ? "bone-in" : null,
    a.skinless ? "skinless" : a.skinless === false ? "skin-on" : null,
    a.lactoseFree ? "lactose-free" : null,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "Standard";
}

const MEAT_OR_PRODUCE =
  /\b(beef|chicken|pork|turkey|lamb|steak|sausage|bacon|ham|salmon|fish|tilapia|shrimp|cod|ground|breast|thigh|wings?|roast|chops?|apples?|bananas?|potatoes|onions|tomatoes|grapes|deli)\b/i;

export function isMeatOrProduce(text: string): boolean {
  return MEAT_OR_PRODUCE.test(text);
}

export function isEggProduct(text: string): boolean {
  return /\beggs?\b/i.test(text) && !/\begg\s*(noodles?|nog|roll|whites?\s+liquid)\b/i.test(text);
}
