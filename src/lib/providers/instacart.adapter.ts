import { ScrapingProviderAdapter } from "./scraping-adapter";
import type { ProviderConfig } from "./provider.interface";
import { encodeTerm, withQuery } from "./url";

export class InstacartAdapter extends ScrapingProviderAdapter {
  readonly config: ProviderConfig = {
    id: "instacart",
    name: "Instacart",
    brandColor: "#0AAD0A",
    baseUrl: "https://www.instacart.com",
    strategy: "http",
    supportsZipCode: false,
    minRequestIntervalMs: 3_000,
    notes:
      "Cross-retailer search results, with prices, are embedded as URL-encoded Apollo JSON. " +
      "Location is inferred by Instacart from the request, not from a URL parameter. " +
      "robots.txt disallows all paths for generic crawlers.",
  };

  buildSearchUrl(query: string): string {
    return withQuery(`${this.config.baseUrl}/store/s`, { k: encodeTerm(query) });
  }
}
