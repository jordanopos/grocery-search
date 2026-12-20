import { describe, expect, it } from "vitest";
import { detectBlock } from "@/lib/scraping/block-detection";
import { extractRelevantContent } from "@/lib/scraping/html-extractor";
import { isAllowed, parseRobots } from "@/lib/scraping/robots";

describe("robots.txt", () => {
  const txt = `
User-agent: Googlebot
Allow: /

User-agent: *
Disallow: /search
Allow: /search/help
Disallow: /s?
Disallow: /*/checkout$
`;
  const rules = parseRobots(txt);

  it("applies the wildcard group, not other bots' groups", () => {
    expect(isAllowed(rules, "/search?q=milk")).toBe(false);
    expect(isAllowed(rules, "/s?searchTerm=milk")).toBe(false);
    expect(isAllowed(rules, "/browse/dairy")).toBe(true);
  });

  it("uses longest match, with Allow winning ties", () => {
    expect(isAllowed(rules, "/search/help")).toBe(true);
  });

  it("supports * and $", () => {
    expect(isAllowed(rules, "/store/checkout")).toBe(false);
    expect(isAllowed(rules, "/store/checkout/x")).toBe(true);
  });

  it("treats 'Disallow: /' as blocking everything", () => {
    expect(isAllowed(parseRobots("User-Agent: *\nDisallow: /"), "/store/s?k=milk")).toBe(false);
  });
});

describe("block detection", () => {
  it("detects Akamai, Cloudflare and redirect bot checks", () => {
    expect(detectBlock(403, "https://www.kroger.com/search", "<HTML><HEAD>\n<TITLE>Access Denied</TITLE>").blocked).toBe(true);
    expect(detectBlock(403, "https://x.test", "<title>Just a moment...</title>").blocked).toBe(true);
    expect(detectBlock(200, "https://www.walmart.com/blocked?url=abc", "").blocked).toBe(true);
  });

  it("does not flag normal pages that mention captcha in scripts", () => {
    const html = "<title>Chobani - Walmart.com</title>" + "x".repeat(30_000) + "<script>captcha</script>";
    expect(detectBlock(200, "https://www.walmart.com/search?q=x", html).blocked).toBe(false);
  });
});

describe("HTML reduction", () => {
  it("extracts product objects from __NEXT_DATA__ and drops irrelevant keys", () => {
    const data = {
      props: {
        pageProps: {
          items: [
            { name: "Chobani Plain Greek Yogurt 32 oz", price: 5.97, canonicalUrl: "/ip/1", tracking: { a: "x".repeat(5000) } },
            { name: "Chobani Vanilla Greek Yogurt 32 oz", price: 5.97, canonicalUrl: "/ip/2" },
          ],
          navigation: [{ name: "Dairy", href: "/dairy" }],
        },
      },
    };
    const html = `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script></body></html>`;
    const r = extractRelevantContent(html, { query: "Chobani Greek Yogurt" });
    expect(r.kind).toBe("embedded-json");
    expect(r.candidateCount).toBe(2);
    expect(r.content).toContain("Chobani Plain Greek Yogurt 32 oz");
    expect(r.content).not.toContain("tracking");
    expect(r.content).not.toContain("Dairy");
  });

  it("decodes URL-encoded Apollo state", () => {
    const state = { a: { item: { name: "Large Eggs 12 ct", price: { priceString: "$3.79" } } } };
    const html = `<script id="node-apollo-state" type="application/json">${encodeURIComponent(JSON.stringify(state))}</script>`;
    const r = extractRelevantContent(html, { query: "eggs" });
    expect(r.kind).toBe("embedded-json");
    expect(r.content).toContain("$3.79");
  });

  it("falls back to visible text without scripts or navigation", () => {
    const html = `<html><body><nav>Menu Deals</nav><main><a href="/p/1">Organic Milk 1 gal</a> $4.99</main><script>var secret=1</script></body></html>`;
    const r = extractRelevantContent(html, { query: "milk" });
    expect(r.kind).toBe("html-text");
    expect(r.content).toContain("Organic Milk 1 gal -> /p/1");
    expect(r.content).not.toContain("secret");
    expect(r.content).not.toContain("Menu Deals");
  });
});
