import * as cheerio from "cheerio";

/**
 * Reduces a retrieved page to the small part that holds product listings, so
 * the extraction model sees a few KB instead of a full HTML document.
 *
 * Strategy:
 *  1. Look for embedded structured data (Next.js __NEXT_DATA__, Apollo state,
 *     JSON-LD, other JSON script tags) and pull out objects that look like
 *     product listings (a name plus a price-like field), pruned to the
 *     relevant keys.
 *  2. If none are found, fall back to the visible text of the main content
 *     plus product-like links and images, with scripts, styles and
 *     navigation removed.
 */

export interface ExtractedContent {
  kind: "embedded-json" | "html-text";
  content: string;
  candidateCount: number;
  originalBytes: number;
}

export interface ExtractOptions {
  query: string;
  maxCandidates?: number;
  maxChars?: number;
}

const NAME_KEYS = ["name", "title", "productName", "displayName", "description"];
const PRICE_KEY = /price|amount|cost/i;
const KEEP_KEY =
  /^(name|title|productName|displayName|brand|brandName|productBrand|manufacturerName|size|packageSize|unitSize|pricingUnitString|price|priceString|priceInfo|currentPrice|linePrice|itemPrice|unitPrice|pricePerUnitString|fullPriceString|wasPrice|regular|promo|offers|lowPrice|highPrice|priceCurrency|currency|amount|value|formattedValue|displayPrice|image|imageUrl|thumbnailUrl|images|url|href|canonicalUrl|productCanonicalUrl|productUrl|evergreenUrl|availability|availabilityStatus|availabilityStatusV2|stockStatus|inStock|display|averageRating|rating|ratingValue|reviewCount|numberOfReviews|productRating|aggregateRating|count|itemCard|viewSection|description|shortDescription|quantity|unit|unitOfMeasure|salesUnit|retailer|retailerName|storeName|sellerName)$/;

const MAX_DEPTH = 5;
const MAX_STRING = 240;

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

export function extractRelevantContent(html: string, opts: ExtractOptions): ExtractedContent {
  const maxCandidates = opts.maxCandidates ?? 30;
  const maxChars = opts.maxChars ?? 24_000;
  const $ = cheerio.load(html);
  const blobs = collectEmbeddedJson($);
  const tokens = queryTokens(opts.query);

  const candidates: { obj: Record<string, Json>; score: number }[] = [];
  const seen = new Set<string>();
  for (const blob of blobs) {
    walk(blob, 0, (obj) => {
      const name = nameOf(obj);
      if (!name || !hasPriceLikeField(obj)) return false;
      const key = name.toLowerCase() + "|" + JSON.stringify(obj["size"] ?? "");
      if (seen.has(key)) return true;
      seen.add(key);
      candidates.push({ obj, score: matchScore(name, tokens) });
      return true; // don't descend into a product's own children
    });
  }

  if (candidates.length > 0) {
    // Keep the most query-relevant candidates, preserving page order among equals.
    const top = candidates
      .map((c, i) => ({ ...c, i }))
      .sort((a, b) => b.score - a.score || a.i - b.i)
      .slice(0, maxCandidates)
      .sort((a, b) => a.i - b.i)
      .map((c) => prune(c.obj, 0));
    let content = top.map((p) => JSON.stringify(p)).join("\n");
    if (content.length > maxChars) content = content.slice(0, maxChars);
    return { kind: "embedded-json", content, candidateCount: top.length, originalBytes: html.length };
  }

  return { ...visibleText($, tokens, maxChars), originalBytes: html.length };
}

function collectEmbeddedJson($: cheerio.CheerioAPI): Json[] {
  const out: Json[] = [];
  $("script").each((_, el) => {
    const type = ($(el).attr("type") || "").toLowerCase();
    const id = $(el).attr("id") || "";
    if (!(type.includes("json") || id === "__NEXT_DATA__")) return;
    let text = $(el).text().trim();
    if (!text) return;
    if (text.startsWith("%7B") || text.startsWith("%5B")) {
      try {
        text = decodeURIComponent(text);
      } catch {
        return;
      }
    }
    try {
      out.push(JSON.parse(text) as Json);
    } catch {
      /* not JSON */
    }
  });
  return out;
}

function walk(node: Json, depth: number, visit: (obj: Record<string, Json>) => boolean) {
  if (depth > 40 || node === null || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) walk(item, depth + 1, visit);
    return;
  }
  if (visit(node)) return;
  for (const v of Object.values(node)) walk(v, depth + 1, visit);
}

function nameOf(obj: Record<string, Json>): string | null {
  for (const k of NAME_KEYS) {
    const v = obj[k];
    if (typeof v === "string" && v.length >= 3 && v.length <= 300 && /[a-z]/i.test(v)) return v;
  }
  return null;
}

function hasPriceLikeField(obj: Record<string, Json>, depth = 0): boolean {
  if (depth > 4) return false;
  for (const [k, v] of Object.entries(obj)) {
    if (PRICE_KEY.test(k)) {
      if (typeof v === "number" && v > 0) return true;
      if (typeof v === "string" && /\d/.test(v)) return true;
      if (v && typeof v === "object" && !Array.isArray(v) && hasPriceLikeField(v, depth + 1)) return true;
    }
    if (v && typeof v === "object" && !Array.isArray(v) && depth < 4 && hasPriceLikeField(v, depth + 1)) return true;
  }
  return false;
}

/** Keep only product-relevant keys; drop empty values, truncate long strings. */
function prune(node: Json, depth: number): Json {
  if (node === null || typeof node !== "object") {
    if (typeof node === "string" && node.length > MAX_STRING) return node.slice(0, MAX_STRING) + "…";
    return node;
  }
  if (depth >= MAX_DEPTH) return null;
  if (Array.isArray(node)) {
    const arr = node.slice(0, 3).map((n) => prune(n, depth + 1)).filter((n) => !isEmpty(n));
    return arr;
  }
  const out: Record<string, Json> = {};
  for (const [k, v] of Object.entries(node)) {
    if (!KEEP_KEY.test(k)) continue;
    const p = prune(v, depth + 1);
    if (!isEmpty(p)) out[k] = p;
  }
  return out;
}

function isEmpty(v: Json): boolean {
  return (
    v === null ||
    v === "" ||
    v === false ||
    (Array.isArray(v) && v.length === 0) ||
    (typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 0)
  );
}

export function queryTokens(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9%/]+/)
    .filter((t) => t.length > 1);
}

function matchScore(name: string, tokens: string[]): number {
  const n = name.toLowerCase();
  return tokens.reduce((s, t) => s + (n.includes(t) ? 1 : 0), 0);
}

function visibleText($: cheerio.CheerioAPI, tokens: string[], maxChars: number) {
  $("script, style, noscript, svg, iframe, template, link, meta, nav, header, footer, form, [aria-hidden=true]").remove();
  const root = $("main").length ? $("main").first() : $("body");

  const links: string[] = [];
  root.find("a[href]").each((_, el) => {
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (text.length > 3 && tokens.some((t) => text.toLowerCase().includes(t)) && links.length < 60) {
      links.push(`${text} -> ${$(el).attr("href")}`);
    }
  });
  const images: string[] = [];
  root.find("img[src]").each((_, el) => {
    const alt = ($(el).attr("alt") || "").trim();
    if (alt && tokens.some((t) => alt.toLowerCase().includes(t)) && images.length < 60) {
      images.push(`${alt} -> ${$(el).attr("src")}`);
    }
  });

  const text = root.text().replace(/\s+/g, " ").trim();
  let content = `PAGE TEXT:\n${text}\n\nPRODUCT LINKS:\n${links.join("\n")}\n\nPRODUCT IMAGES:\n${images.join("\n")}`;
  if (content.length > maxChars) content = content.slice(0, maxChars);
  return { kind: "html-text" as const, content, candidateCount: links.length };
}
