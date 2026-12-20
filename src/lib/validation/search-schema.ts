import { z } from "zod";

export const ZipCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{5}$/, "ZIP code must be 5 digits");

export const SearchRequestSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2, "Enter at least 2 characters")
    .max(100, "Search is too long")
    // Product names only: letters, digits, spaces and common punctuation.
    .regex(/^[\p{L}\p{N}\s'&%.,/+()-]+$/u, "Search contains unsupported characters"),
  zipCode: ZipCodeSchema.optional(),
});
export type SearchRequest = z.infer<typeof SearchRequestSchema>;

export const SearchIdSchema = z.string().regex(/^[a-z0-9]{20,32}$/i, "Invalid search id");

/** Canonical form used for caching and de-duplication. */
export function normalizeQuery(query: string): string {
  return query.toLowerCase().replace(/\s+/g, " ").trim();
}
