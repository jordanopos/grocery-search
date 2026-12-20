import { ScrapingProviderAdapter } from "./scraping-adapter";
import type { ProviderConfig } from "./provider.interface";
import { encodeTerm } from "./url";

export class DoorDashAdapter extends ScrapingProviderAdapter {
  readonly config: ProviderConfig = {
    id: "doordash",
    name: "DoorDash",
    brandColor: "#FF3008",
    baseUrl: "https://www.doordash.com",
    strategy: "http+browser",
    supportsZipCode: false,
    minRequestIntervalMs: 3_000,
    notes:
      "Protected by a Cloudflare managed challenge (HTTP 403 for automated requests, including robots.txt). " +
      "Store search also depends on a delivery address set in a signed-in session. Reported as blocked.",
  };

  buildSearchUrl(query: string): string {
    return `${this.config.baseUrl}/search/store/${encodeTerm(query)}/`;
  }
}
