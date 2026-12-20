import { z } from "zod";
import { ProductSchema } from "./product";

export const ProviderIdSchema = z.enum([
  "walmart",
  "kroger",
  "aldi",
  "target",
  "doordash",
  "instacart",
]);
export type ProviderId = z.infer<typeof ProviderIdSchema>;

export const ProviderStatusSchema = z.enum([
  "pending",
  "running",
  "success",
  "empty",
  "error",
]);
export type ProviderStatus = z.infer<typeof ProviderStatusSchema>;

/**
 * Machine-readable reasons a provider failed. Distinguishes "we could not
 * retrieve data" from "the provider returned no matching products" (status
 * `empty`) and from products that are merely out of stock.
 */
export const ProviderErrorCodeSchema = z.enum([
  "robots_disallowed",
  "blocked",
  "http_error",
  "timeout",
  "network",
  "not_configured",
  "no_product_data",
  "extraction_failed",
  "browser_required",
  "internal",
]);
export type ProviderErrorCode = z.infer<typeof ProviderErrorCodeSchema>;

export const ProviderResultSchema = z.object({
  provider: ProviderIdSchema,
  providerName: z.string(),
  status: ProviderStatusSchema,
  products: z.array(ProductSchema),
  error: z.string().nullable(),
  errorCode: ProviderErrorCodeSchema.nullable(),
  source: z.enum(["live", "cache"]).nullable(),
  sourceUrl: z.string().nullable(),
  fetchMethod: z.string().nullable(),
  extractionMethod: z.string().nullable(),
  durationMs: z.number().nullable(),
  retrievedAt: z.string().nullable(),
});
export type ProviderResult = z.infer<typeof ProviderResultSchema>;

/** Public description of a provider, returned by GET /api/providers. */
export interface ProviderInfo {
  id: ProviderId;
  name: string;
  brandColor: string;
  searchUrlExample: string;
  strategy: string;
  supportsZipCode: boolean;
  enabled: boolean;
  notes: string;
}
