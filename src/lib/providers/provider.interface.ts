import type { Logger } from "@/lib/logger";
import type { Product } from "@/types/product";
import type { ProviderId } from "@/types/provider";

/** How a provider's data is retrieved. */
export type ScrapingStrategy =
  | "http" // browserless HTTP request, data in the HTML
  | "http+browser" // HTTP first, headless browser if results are rendered client-side
  | "api"; // official provider API

export interface ProviderConfig {
  id: ProviderId;
  name: string;
  /** Brand color used for the provider badge in the UI. */
  brandColor: string;
  baseUrl: string;
  strategy: ScrapingStrategy;
  /** Whether the ZIP code actually changes the results this provider returns. */
  supportsZipCode: boolean;
  /** Minimum delay between requests to this provider's host. */
  minRequestIntervalMs: number;
  /** Shown in GET /api/providers and the UI. Documents what we learned about the site. */
  notes: string;
}

export interface ProviderSearchContext {
  query: string;
  zipCode: string;
  signal: AbortSignal;
  log: Logger;
}

export interface ProviderSearchResult {
  products: Product[];
  sourceUrl: string;
  fetchMethod: "http" | "browser" | "api";
  extractionMethod: string;
  /** True when the content came from the raw page cache. */
  fromRawCache: boolean;
}

/** Every provider implements this; add a provider by adding an adapter. */
export interface ProviderAdapter {
  readonly config: ProviderConfig;
  /** Builds the provider's search URL with a properly encoded query. */
  buildSearchUrl(query: string, zipCode: string): string;
  /** Whether the adapter can run with the current configuration. */
  isEnabled(): boolean;
  search(ctx: ProviderSearchContext): Promise<ProviderSearchResult>;
}
