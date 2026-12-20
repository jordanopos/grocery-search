import { ScrapingProviderAdapter } from "./scraping-adapter";
import type { ProviderConfig } from "./provider.interface";
import { encodeTerm, withQuery } from "./url";

export class TargetAdapter extends ScrapingProviderAdapter {
  readonly config: ProviderConfig = {
    id: "target",
    name: "Target",
    brandColor: "#CC0000",
    baseUrl: "https://www.target.com",
    strategy: "http+browser",
    supportsZipCode: false,
    minRequestIntervalMs: 3_000,
    notes:
      "The search page HTML loads over plain HTTP but products are rendered client-side, " +
      "so results need the browser fallback. robots.txt disallows /s? for generic crawlers.",
  };

  protected resultsSelector = "[data-test='@web/site-top-of-funnel/ProductCardWrapper']";

  buildSearchUrl(query: string, zipCode: string): string {
    return withQuery(`${this.config.baseUrl}/s`, { searchTerm: encodeTerm(query), zip: zipCode });
  }
}
