import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import type { Logger } from "@/lib/logger";
import type { ProviderAdapter } from "@/lib/providers/provider.interface";
import { ProviderError, toProviderError } from "@/lib/scraping/errors";
import { ProductSchema } from "@/types/product";
import type { Prisma } from "@/generated/prisma/client";

/**
 * Runs one provider for one search and records the outcome on its
 * ProviderResult row. Never throws: failures become a provider-level error
 * so the other providers' results are unaffected.
 */
export async function runProvider(opts: {
  searchId: string;
  adapter: ProviderAdapter;
  query: string;
  normalizedQuery: string;
  zipCode: string;
  log: Logger;
}): Promise<void> {
  const { searchId, adapter, normalizedQuery, zipCode } = opts;
  const provider = adapter.config.id;
  const log = opts.log.child({ provider });
  const where = { searchId_provider: { searchId, provider } };
  const cfg = env();

  // 1. Normalized-result cache: reuse a recent finished result for the same query + ZIP.
  if (cfg.CACHE_TTL_SECONDS > 0) {
    const cached = await db.providerResult.findFirst({
      where: {
        provider,
        normalizedQuery,
        zipCode,
        status: { in: ["success", "empty"] },
        source: "live",
        retrievedAt: { gte: new Date(Date.now() - cfg.CACHE_TTL_SECONDS * 1000) },
        searchId: { not: searchId },
      },
      orderBy: { retrievedAt: "desc" },
    });
    if (cached) {
      await db.providerResult.update({
        where,
        data: {
          status: cached.status,
          source: "cache",
          products: cached.products ?? undefined,
          sourceUrl: cached.sourceUrl,
          fetchMethod: cached.fetchMethod,
          extractionMethod: cached.extractionMethod,
          durationMs: 0,
          retrievedAt: cached.retrievedAt,
          error: null,
          errorCode: null,
        },
      });
      log.info("provider served from cache", { cachedFrom: cached.searchId });
      return;
    }
  }

  await db.providerResult.update({ where, data: { status: "running" } });
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new ProviderError("timeout", "The provider took too long to respond.")),
    cfg.PROVIDER_TIMEOUT_MS,
  );

  try {
    const result = await adapter.search({
      query: opts.query,
      zipCode,
      signal: controller.signal,
      log,
    });
    // Validate before storing: only schema-valid products reach the frontend.
    const products = result.products.filter((p) => ProductSchema.safeParse(p).success);
    await db.providerResult.update({
      where,
      data: {
        status: products.length > 0 ? "success" : "empty",
        source: "live",
        products: products as unknown as Prisma.InputJsonValue,
        sourceUrl: result.sourceUrl,
        fetchMethod: result.fetchMethod,
        extractionMethod: result.extractionMethod,
        durationMs: Date.now() - started,
        retrievedAt: new Date(),
        error: null,
        errorCode: null,
      },
    });
    log.info("provider finished", { products: products.length, ms: Date.now() - started });
  } catch (err) {
    const e = controller.signal.aborted && controller.signal.reason instanceof ProviderError
      ? controller.signal.reason
      : toProviderError(err);
    log.warn("provider failed", { code: e.code, msg: e.message, ms: Date.now() - started });
    await db.providerResult.update({
      where,
      data: {
        status: "error",
        source: null,
        errorCode: e.code,
        error: e.message,
        sourceUrl: safeUrl(() => adapter.buildSearchUrl(opts.query, zipCode)),
        durationMs: Date.now() - started,
        retrievedAt: new Date(),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function safeUrl(fn: () => string): string | null {
  try {
    return fn();
  } catch {
    return null;
  }
}
