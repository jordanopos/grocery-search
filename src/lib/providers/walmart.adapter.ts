import { ScrapingProviderAdapter } from "./scraping-adapter";
import type { ProviderConfig } from "./provider.interface";
import { encodeTerm, withQuery } from "./url";

export class WalmartAdapter extends ScrapingProviderAdapter {
  readonly config: ProviderConfig = {
    id: "walmart",
    name: "Walmart",
    brandColor: "#0071DC",
    baseUrl: "https://www.walmart.com",
    strategy: "http",
    supportsZipCode: false,
    minRequestIntervalMs: 3_000,
    notes:
      "Search pages are server-rendered with product data in __NEXT_DATA__ (no browser needed). " +
      "Prices are only included once a store is selected; the zip parameter alone does not select one, " +
      "so products may come back without prices. robots.txt disallows /search for generic crawlers.",
  };

  buildSearchUrl(query: string, zipCode: string): string {
    return withQuery(`${this.config.baseUrl}/search`, { q: encodeTerm(query), zip: zipCode });
  }
}
