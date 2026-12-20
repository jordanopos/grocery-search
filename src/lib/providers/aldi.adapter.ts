import { ScrapingProviderAdapter } from "./scraping-adapter";
import type { ProviderConfig } from "./provider.interface";
import { encodeTerm, withQuery } from "./url";

export class AldiAdapter extends ScrapingProviderAdapter {
  readonly config: ProviderConfig = {
    id: "aldi",
    name: "ALDI",
    brandColor: "#00005F",
    baseUrl: "https://www.aldi.us",
    strategy: "http+browser",
    supportsZipCode: false,
    minRequestIntervalMs: 3_000,
    notes:
      "The original /results?q= pattern now returns 404. ALDI's US store runs on the Instacart " +
      "storefront platform; search lives at /store/aldi/s?k=. The page loads over plain HTTP but search " +
      "results are fetched client-side (not in the embedded Apollo JSON), so they need the browser fallback. " +
      "robots.txt disallows all paths for generic crawlers.",
  };

  buildSearchUrl(query: string): string {
    return withQuery(`${this.config.baseUrl}/store/aldi/s`, { k: encodeTerm(query) });
  }
}
