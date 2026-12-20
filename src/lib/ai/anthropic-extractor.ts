import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ProviderError } from "@/lib/scraping/errors";
import type { ExtractionInput, ProductExtractor } from "./extraction-provider";
import { ExtractionResultSchema, type ExtractionResult } from "./extraction-schema";
import { buildExtractionPrompt, EXTRACTION_SYSTEM_PROMPT } from "./prompt";

export const DEFAULT_ANTHROPIC_MODEL = "claude-opus-5-5";

/**
 * Claude structured-output extraction. The response is constrained to the
 * Zod schema by the API and parsed/validated by the SDK. Server-side refusal
 * fallbacks are enabled so a rare policy decline is retried on another model
 * instead of failing the provider.
 */
export class AnthropicExtractor implements ProductExtractor {
  readonly id = "ai:anthropic";
  readonly model: string;
  private client: Anthropic;

  constructor(apiKey: string, model?: string) {
    this.client = new Anthropic({ apiKey, timeout: 60_000, maxRetries: 2 });
    this.model = model ?? DEFAULT_ANTHROPIC_MODEL;
  }

  async extract(input: ExtractionInput): Promise<ExtractionResult> {
    let response;
    try {
      response = await this.client.beta.messages.parse(
        {
          model: this.model,
          max_tokens: 16_000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: EXTRACTION_SYSTEM_PROMPT,
          // Copying values out of a page is a simple task: low effort keeps it fast and cheap.
          output_config: { effort: "low", format: betaZodOutputFormat(ExtractionResultSchema) },
          messages: [{ role: "user", content: buildExtractionPrompt(input) }],
        },
        { signal: input.signal },
      );
    } catch (err) {
      if (err instanceof Anthropic.RateLimitError) {
        throw new ProviderError("extraction_failed", "AI extraction was rate limited. Try again shortly.", true);
      }
      if (err instanceof Anthropic.AuthenticationError) {
        throw new ProviderError("not_configured", "The Anthropic API key was rejected.");
      }
      if (err instanceof Anthropic.APIError) {
        throw new ProviderError("extraction_failed", `AI extraction failed: ${err.message}`);
      }
      throw err;
    }

    if (response.stop_reason === "refusal") {
      throw new ProviderError("extraction_failed", "The AI model declined to process this page.");
    }
    if (response.stop_reason === "max_tokens") {
      throw new ProviderError("extraction_failed", "AI extraction output was cut off.");
    }
    const parsed = ExtractionResultSchema.safeParse(response.parsed_output);
    if (!parsed.success) {
      throw new ProviderError("extraction_failed", "AI extraction returned data that failed validation.");
    }
    return parsed.data;
  }
}
