import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getExtractor } from "@/lib/ai/extraction-provider";
import { groundExtraction } from "@/lib/ai/grounding";
import { normalizeProduct } from "@/lib/comparison/normalize-product";
import { fetchWithBrowser } from "@/lib/scraping/browser-fallback";
import { ProviderError } from "@/lib/scraping/errors";
import { extractRelevantContent, type ExtractedContent } from "@/lib/scraping/html-extractor";
import { fetchPage } from "@/lib/scraping/http-client";
import { assertRobotsAllowed } from "@/lib/scraping/robots-checker";
import type { Product } from "@/types/product";
import type {
  ProviderAdapter,
  ProviderConfig,
  ProviderSearchContext,
  ProviderSearchResult,
} from "./provider.interface";

interface RetrievedContent {
  extracted: ExtractedContent;
  finalUrl: string;
  fetchMethod: "http" | "browser";
  fromRawCache: boolean;
}

/**
 * Shared pipeline for providers scraped from their search page:
 *   robots.txt check -> raw cache -> HTTP fetch (-> browser fallback)
 *   -> reduce HTML to product content -> AI extraction (structured output)
 *   -> grounding check against the source -> normalization in code.
 * Providers customise it through their config and the overridable hooks.
 */
export abstract class ScrapingProviderAdapter implements ProviderAdapter {
  abstract readonly config: ProviderConfig;
  abstract buildSearchUrl(query: string, zipCode: string): string;

  /** CSS selector that indicates results have rendered (browser fallback). */
  protected resultsSelector?: string;
  /** Minimum embedded candidates before the page is considered to hold results. */
  protected minCandidates = 1;

  isEnabled(): boolean {
    return true;
  }

  async search(ctx: ProviderSearchContext): Promise<ProviderSearchResult> {
    const url = this.buildSearchUrl(ctx.query, ctx.zipCode);
    await assertRobotsAllowed(url);

    // Retrieval runs first so access problems (blocked, 404) are reported
    // accurately even when AI extraction is not configured.
    const retrieved = await this.retrieve(url, ctx);
    const extractor = await getExtractor();
    const products = await this.extract(retrieved, ctx);
    return {
      products,
      sourceUrl: url,
      fetchMethod: retrieved.fetchMethod,
      extractionMethod: `${extractor.id}:${extractor.model}`,
      fromRawCache: retrieved.fromRawCache,
    };
  }

  protected async retrieve(url: string, ctx: ProviderSearchContext): Promise<RetrievedContent> {
    const cacheKey = createHash("sha256").update(`${this.config.id}|${url}`).digest("hex");
    const cached = await db.rawPageCache.findUnique({ where: { key: cacheKey } });
    if (cached && cached.expiresAt > new Date()) {
      ctx.log.info("raw cache hit", { url });
      return {
        extracted: JSON.parse(cached.content) as ExtractedContent,
        finalUrl: cached.url,
        fetchMethod: cached.fetchMethod as "http" | "browser",
        fromRawCache: true,
      };
    }

    let fetchMethod: "http" | "browser" = "http";
    let page = await fetchPage(url, { minIntervalMs: this.config.minRequestIntervalMs, signal: ctx.signal, log: ctx.log });
    let extracted = extractRelevantContent(page.html, { query: ctx.query });
    ctx.log.info("page reduced", {
      kind: extracted.kind,
      candidates: extracted.candidateCount,
      fromBytes: extracted.originalBytes,
      toChars: extracted.content.length,
    });

    if (extracted.kind !== "embedded-json" || extracted.candidateCount < this.minCandidates) {
      if (this.config.strategy === "http+browser") {
        page = await fetchWithBrowser(url, { waitForSelector: this.resultsSelector, log: ctx.log });
        fetchMethod = "browser";
        extracted = extractRelevantContent(page.html, { query: ctx.query });
      }
    }
    if (extracted.kind === "html-text" && extracted.candidateCount === 0) {
      throw new ProviderError(
        "no_product_data",
        "The page loaded but contained no product data that could be read without running its JavaScript.",
      );
    }

    const ttl = env().RAW_CACHE_TTL_SECONDS;
    if (ttl > 0) {
      const data = {
        provider: this.config.id,
        url: page.finalUrl,
        content: JSON.stringify(extracted),
        fetchMethod,
        fetchedAt: new Date(),
        expiresAt: new Date(Date.now() + ttl * 1000),
      };
      await db.rawPageCache.upsert({ where: { key: cacheKey }, create: { key: cacheKey, ...data }, update: data });
    }
    return { extracted, finalUrl: page.finalUrl, fetchMethod, fromRawCache: false };
  }

  protected async extract(retrieved: RetrievedContent, ctx: ProviderSearchContext): Promise<Product[]> {
    const extractor = await getExtractor();
    const started = Date.now();
    const result = await extractor.extract({
      providerName: this.config.name,
      query: ctx.query,
      sourceUrl: retrieved.finalUrl,
      contentKind: retrieved.extracted.kind,
      content: retrieved.extracted.content,
      signal: ctx.signal,
    });
    const grounded = groundExtraction(result.products, retrieved.extracted.content);
    ctx.log.info("extraction done", {
      model: extractor.model,
      ms: Date.now() - started,
      returned: result.products.length,
      kept: grounded.kept.length,
      droppedUngrounded: grounded.droppedProducts,
      nulledFields: grounded.nulledFields,
    });

    const products: Product[] = [];
    for (const p of grounded.kept) {
      const n = normalizeProduct(p, {
        providerName: this.config.name,
        baseUrl: this.config.baseUrl,
        sourceUrl: retrieved.finalUrl,
        query: ctx.query,
      });
      if (n) products.push(n);
    }
    return products;
  }
}
