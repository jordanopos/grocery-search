import { describe, expect, it } from "vitest";
import { getProviders, getProvider } from "@/lib/providers/provider-registry";
import { encodeTerm, withQuery } from "@/lib/providers/url";

describe("provider search URL construction", () => {
  const q = "Chobani Greek Yogurt";
  const zip = "53211";

  it.each([
    ["walmart", "https://www.walmart.com/search?q=Chobani%20Greek%20Yogurt&zip=53211"],
    ["kroger", "https://www.kroger.com/search?query=Chobani%20Greek%20Yogurt"],
    // The spec's /results?q= pattern returns 404; ALDI search moved to the storefront path.
    ["aldi", "https://www.aldi.us/store/aldi/s?k=Chobani%20Greek%20Yogurt"],
    ["target", "https://www.target.com/s?searchTerm=Chobani%20Greek%20Yogurt&zip=53211"],
    ["doordash", "https://www.doordash.com/search/store/Chobani%20Greek%20Yogurt/"],
    ["instacart", "https://www.instacart.com/store/s?k=Chobani%20Greek%20Yogurt"],
  ] as const)("%s", (id, expected) => {
    expect(getProvider(id)!.buildSearchUrl(q, zip)).toBe(expected);
  });

  it("registers all six providers in display order", () => {
    expect(getProviders().map((p) => p.config.id)).toEqual(["walmart", "kroger", "aldi", "target", "doordash", "instacart"]);
  });

  it("encodes reserved characters and collapses whitespace", () => {
    expect(encodeTerm("  Ben &   Jerry's 1/2 gal ")).toBe("Ben%20%26%20Jerry's%201%2F2%20gal");
    expect(encodeTerm("café?#")).toBe("caf%C3%A9%3F%23");
  });

  it("never lets a query inject extra URL parameters", () => {
    const url = new URL(getProvider("walmart")!.buildSearchUrl("milk&zip=99999", zip));
    expect(url.searchParams.get("q")).toBe("milk&zip=99999");
    expect(url.searchParams.getAll("zip")).toEqual(["53211"]);
  });

  it("produces valid URLs for every provider", () => {
    for (const p of getProviders()) {
      expect(() => new URL(p.buildSearchUrl("ground beef 93/7", zip))).not.toThrow();
    }
  });

  it("withQuery skips empty values", () => {
    expect(withQuery("https://x.test/s", { a: "1", b: undefined, c: "" })).toBe("https://x.test/s?a=1");
  });
});
