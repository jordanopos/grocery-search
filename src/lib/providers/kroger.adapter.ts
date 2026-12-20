import "server-only";
import { env } from "@/lib/env";
import { normalizeProduct } from "@/lib/comparison/normalize-product";
import { ProviderError } from "@/lib/scraping/errors";
import type { Product } from "@/types/product";
import { krogerImage, krogerSearch } from "./kroger-api";
import type { ProviderConfig, ProviderSearchContext, ProviderSearchResult } from "./provider.interface";
import { ScrapingProviderAdapter } from "./scraping-adapter";
import { encodeTerm, withQuery } from "./url";

/**
 * Kroger: uses the official Kroger API when KROGER_CLIENT_ID/SECRET are set
 * (store-level prices for the ZIP code, no scraping, no AI). Without
 * credentials it tries the website, which is protected by Akamai and is
 * reported as blocked.
 */
export class KrogerAdapter extends ScrapingProviderAdapter {
  readonly config: ProviderConfig = {
    id: "kroger",
    name: "Kroger",
    brandColor: "#21409A",
    baseUrl: "https://www.kroger.com",
    strategy: "api",
    supportsZipCode: true,
    minRequestIntervalMs: 1_000,
    notes:
      "kroger.com is inconsistent: some automated requests get Akamai 'Access Denied' (HTTP 403), others get " +
      "server-rendered results as page text (no embedded JSON), which the AI extractor reads. " +
      "The free official Kroger API provides product search with prices for the nearest Kroger-family store " +
      "(e.g. Pick 'n Save / Metro Market around Milwaukee). Set KROGER_CLIENT_ID and KROGER_CLIENT_SECRET.",
  };

  buildSearchUrl(query: string): string {
    return withQuery(`${this.config.baseUrl}/search`, { query: encodeTerm(query) });
  }

  async search(ctx: ProviderSearchContext): Promise<ProviderSearchResult> {
    const cfg = env();
    if (!cfg.KROGER_CLIENT_ID || !cfg.KROGER_CLIENT_SECRET) {
      try {
        return await super.search(ctx);
      } catch (err) {
        if (err instanceof ProviderError && (err.code === "blocked" || err.code === "robots_disallowed")) {
          throw new ProviderError(
            err.code,
            `${err.message} Add free Kroger API credentials (KROGER_CLIENT_ID / KROGER_CLIENT_SECRET) to get Kroger prices.`,
          );
        }
        throw err;
      }
    }

    const { products, storeName } = await krogerSearch({
      clientId: cfg.KROGER_CLIENT_ID,
      clientSecret: cfg.KROGER_CLIENT_SECRET,
      query: ctx.query,
      zipCode: ctx.zipCode,
      signal: ctx.signal,
    });
    const sourceUrl = this.buildSearchUrl(ctx.query);
    const out: Product[] = [];
    for (const p of products) {
      const item = p.items?.[0];
      const promo = item?.price?.promo;
      const regular = item?.price?.regular;
      const price = promo && promo > 0 ? promo : regular && regular > 0 ? regular : null;
      const byWeight = item?.soldBy?.toUpperCase() === "WEIGHT";
      const stock = item?.inventory?.stockLevel ?? null;
      const n = normalizeProduct(
        {
          name: p.description,
          brand: p.brand ?? null,
          description: null,
          priceText: price === null ? null : `$${price.toFixed(2)}${byWeight ? "/lb" : ""}`,
          sizeText: item?.size ?? null,
          imageUrl: krogerImage(p),
          productUrl: p.productPageURI ? `${this.config.baseUrl}${p.productPageURI}` : null,
          availabilityText: stock === "TEMPORARILY_OUT_OF_STOCK" ? "out of stock" : stock === "LOW" ? "limited" : stock === "HIGH" ? "in stock" : null,
          rating: null,
          reviewCount: null,
          storeName: storeName ? `Kroger · ${storeName}` : "Kroger",
        },
        { providerName: this.config.name, baseUrl: this.config.baseUrl, sourceUrl, query: ctx.query },
      );
      if (n) out.push(n);
    }
    return { products: out, sourceUrl, fetchMethod: "api", extractionMethod: "api:kroger", fromRawCache: false };
  }
}
