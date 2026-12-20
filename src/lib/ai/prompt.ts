export const EXTRACTION_SYSTEM_PROMPT = `You extract grocery product listings from content retrieved from a store's search results page.

Rules:
- Only use information present in the provided source. Copy values exactly as they appear.
- Never invent, estimate, infer or calculate a value. If a field is not in the source for that product, return null.
- priceText is the current selling price string as shown (for example "$6.99" or "$5.47/lb"). Do not compute prices, totals or unit prices.
- Copy URLs exactly as they appear (relative paths are fine).
- Include only real product listings. Skip navigation, ads for unrelated categories, store promotions and recipe content.
- Return at most 30 products, in the order they appear.
- If the source contains no product listings, return an empty products array.`;

export function buildExtractionPrompt(input: {
  providerName: string;
  query: string;
  sourceUrl: string;
  contentKind: string;
  content: string;
}): string {
  return `Store: ${input.providerName}
Search query: ${input.query}
Source URL: ${input.sourceUrl}
Content type: ${input.contentKind === "embedded-json" ? "product objects from the page's embedded JSON, one per line" : "visible page text with product links and images"}

<source>
${input.content}
</source>

Extract the product listings from the source.`;
}
