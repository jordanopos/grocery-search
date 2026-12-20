import { z } from "zod";

/** Normalized measurement units used for unit-price comparison. */
export const UnitSchema = z.enum(["oz", "lb", "fl oz", "count"]);
export type Unit = z.infer<typeof UnitSchema>;

/** Only http(s) URLs: they are rendered as links and image sources. */
const HttpUrlSchema = z.url({ protocol: /^https?$/ });

export const AvailabilitySchema = z.enum([
  "available",
  "limited",
  "out_of_stock",
  "unknown",
]);
export type Availability = z.infer<typeof AvailabilitySchema>;

/**
 * A normalized product. Every factual field is nullable: if a value was not
 * present in the retrieved source it is null, never guessed.
 */
export const ProductSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  brand: z.string().nullable(),
  description: z.string().nullable(),
  price: z.number().nonnegative().nullable(),
  currency: z.literal("USD").nullable(),
  size: z.string().nullable(),
  /** Price per `unit`, computed in application code (never by the LLM). */
  unitPrice: z.number().nonnegative().nullable(),
  unit: UnitSchema.nullable(),
  /** Total package quantity expressed in `unit` (e.g. 32 for a 32 oz tub). */
  quantity: z.number().positive().nullable(),
  imageUrl: HttpUrlSchema.nullable(),
  productUrl: HttpUrlSchema.nullable(),
  availability: AvailabilitySchema,
  rating: z.number().min(0).max(5).nullable(),
  reviewCount: z.number().int().nonnegative().nullable(),
  storeName: z.string().nullable(),
  sourceUrl: HttpUrlSchema,
  /** True when the product name matches the search query well. */
  relevant: z.boolean(),
});
export type Product = z.infer<typeof ProductSchema>;
