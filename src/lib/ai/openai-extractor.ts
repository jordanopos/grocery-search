import "server-only";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { ProviderError } from "@/lib/scraping/errors";
import type { ExtractionInput, ProductExtractor } from "./extraction-provider";
import { ExtractionResultSchema, type ExtractionResult } from "./extraction-schema";
import { buildExtractionPrompt, EXTRACTION_SYSTEM_PROMPT } from "./prompt";

/** Override with AI_MODEL to use a different OpenAI model. */
export const DEFAULT_OPENAI_MODEL = "gpt-5";

/** OpenAI Responses API with strict JSON-schema structured output. */
export class OpenAIExtractor implements ProductExtractor {
  readonly id = "ai:openai";
  readonly model: string;
  private client: OpenAI;

  constructor(apiKey: string, model?: string) {
    this.client = new OpenAI({ apiKey, timeout: 60_000, maxRetries: 2 });
    this.model = model ?? DEFAULT_OPENAI_MODEL;
  }

  async extract(input: ExtractionInput): Promise<ExtractionResult> {
    let response;
    try {
      response = await this.client.responses.parse(
        {
          model: this.model,
          instructions: EXTRACTION_SYSTEM_PROMPT,
          input: buildExtractionPrompt(input),
          text: { format: zodTextFormat(ExtractionResultSchema, "product_extraction") },
        },
        { signal: input.signal },
      );
    } catch (err) {
      if (err instanceof OpenAI.RateLimitError) {
        throw new ProviderError("extraction_failed", "AI extraction was rate limited. Try again shortly.", true);
      }
      if (err instanceof OpenAI.AuthenticationError) {
        throw new ProviderError("not_configured", "The OpenAI API key was rejected.");
      }
      if (err instanceof OpenAI.APIError) {
        throw new ProviderError("extraction_failed", `AI extraction failed: ${err.message}`);
      }
      throw err;
    }
    const parsed = ExtractionResultSchema.safeParse(response.output_parsed);
    if (!parsed.success) {
      throw new ProviderError("extraction_failed", "AI extraction returned data that failed validation.");
    }
    return parsed.data;
  }
}
