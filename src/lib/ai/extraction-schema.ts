import { z } from "zod";

/**
 * What the extraction model returns. Values are copied text from the source,
 * not computed: prices stay as displayed strings ("$6.99") and are parsed in
 * code; unit prices are never requested from the model.
 */
export const ExtractedProductSchema = z.object({
  name: z.string().describe("Product name exactly as shown in the source."),
  brand: z.string().nullable().describe("Brand if explicitly present, else null."),
  description: z.string().nullable().describe("Short description if present, else null."),
  priceText: z
    .string()
    .nullable()
    .describe('Current selling price exactly as displayed, e.g. "$6.99" or "$5.47/lb". Null if no price is shown.'),
  sizeText: z.string().nullable().describe('Package size exactly as shown, e.g. "32 oz", "12 ct". Null if absent.'),
  imageUrl: z.string().nullable().describe("Image URL copied from the source, else null."),
  productUrl: z.string().nullable().describe("Product page URL or path copied from the source, else null."),
  availabilityText: z
    .string()
    .nullable()
    .describe('Stock/availability text as shown, e.g. "In stock", "Out of stock". Null if absent.'),
  rating: z.number().nullable().describe("Average star rating if present, else null."),
  reviewCount: z.number().nullable().describe("Number of reviews if present, else null."),
  storeName: z.string().nullable().describe("Store/retailer selling this item if stated, else null."),
});
export type ExtractedProduct = z.infer<typeof ExtractedProductSchema>;

export const ExtractionResultSchema = z.object({
  products: z.array(ExtractedProductSchema),
});
export type ExtractionResult = z.infer<typeof ExtractionResultSchema>;
