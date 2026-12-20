import "server-only";
import { env } from "@/lib/env";
import { ProviderError } from "@/lib/scraping/errors";
import type { ExtractionResult } from "./extraction-schema";

export interface ExtractionInput {
  providerName: string;
  query: string;
  sourceUrl: string;
  contentKind: string;
  content: string;
  signal?: AbortSignal;
}

export interface ProductExtractor {
  /** e.g. "ai:anthropic" */
  readonly id: string;
  readonly model: string;
  extract(input: ExtractionInput): Promise<ExtractionResult>;
}

let instance: ProductExtractor | undefined;

/** Returns the configured extractor (AI_PROVIDER), or throws `not_configured`. */
export async function getExtractor(): Promise<ProductExtractor> {
  if (instance) return instance;
  const cfg = env();
  if (cfg.AI_PROVIDER === "anthropic") {
    if (!cfg.ANTHROPIC_API_KEY) {
      throw new ProviderError("not_configured", "AI extraction is not configured: set ANTHROPIC_API_KEY (or switch AI_PROVIDER).");
    }
    const { AnthropicExtractor } = await import("./anthropic-extractor");
    instance = new AnthropicExtractor(cfg.ANTHROPIC_API_KEY, cfg.AI_MODEL);
  } else {
    if (!cfg.OPENAI_API_KEY) {
      throw new ProviderError("not_configured", "AI extraction is not configured: set OPENAI_API_KEY (or switch AI_PROVIDER).");
    }
    const { OpenAIExtractor } = await import("./openai-extractor");
    instance = new OpenAIExtractor(cfg.OPENAI_API_KEY, cfg.AI_MODEL);
  }
  return instance;
}
