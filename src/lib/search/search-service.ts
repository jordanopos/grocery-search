import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { compareProducts } from "@/lib/comparison/compare";
import type { SearchResponse } from "@/types/search";
import { getProvider, getProviders } from "@/lib/providers/provider-registry";
import { normalizeQuery } from "@/lib/validation/search-schema";
import { ProductSchema, type Product } from "@/types/product";
import {
  ProviderErrorCodeSchema,
  ProviderIdSchema,
  type ProviderId,
  type ProviderResult,
} from "@/types/provider";
import { z } from "zod";
import { enqueue, isQueued } from "./job-queue";
import { runProvider } from "./run-provider";


/** In-flight de-duplication: identical query + ZIP share one search. */
const g = globalThis as unknown as { __inflight?: Map<string, string> };
const inflight = (g.__inflight ??= new Map<string, string>());

export async function startSearch(query: string, zipCode?: string): Promise<{ searchId: string; deduplicated: boolean }> {
  const zip = zipCode ?? env().DEFAULT_ZIP_CODE;
  const normalizedQuery = normalizeQuery(query);
  const key = `${normalizedQuery}|${zip}`;

  const existing = inflight.get(key);
  if (existing && isQueued(existing)) return { searchId: existing, deduplicated: true };

  const providers = getProviders();
  const search = await db.search.create({
    data: {
      query: query.trim(),
      normalizedQuery,
      zipCode: zip,
      providers: {
        create: providers.map((p) => ({ provider: p.config.id, normalizedQuery, zipCode: zip })),
      },
    },
  });

  inflight.set(key, search.id);
  enqueue(search.id, async () => {
    try {
      await runSearch(search.id);
    } finally {
      if (inflight.get(key) === search.id) inflight.delete(key);
    }
  });
  return { searchId: search.id, deduplicated: false };
}

async function runSearch(searchId: string) {
  const search = await db.search.update({ where: { id: searchId }, data: { status: "running" } });
  const log = logger.child({ searchId, query: search.query, zip: search.zipCode });
  log.info("search started");
  const started = Date.now();

  // All providers run concurrently; each records its own result as it finishes.
  await Promise.allSettled(
    getProviders().map((adapter) =>
      runProvider({
        searchId,
        adapter,
        query: search.query,
        normalizedQuery: search.normalizedQuery,
        zipCode: search.zipCode,
        log,
      }),
    ),
  );

  await db.search.update({ where: { id: searchId }, data: { status: "completed", completedAt: new Date() } });
  log.info("search completed", { ms: Date.now() - started });
}

export async function getSearch(searchId: string): Promise<SearchResponse | null> {
  const search = await db.search.findUnique({ where: { id: searchId }, include: { providers: true } });
  if (!search) return null;

  const order = new Map(getProviders().map((p, i) => [p.config.id, i]));
  const providers: ProviderResult[] = search.providers
    .filter((r) => ProviderIdSchema.safeParse(r.provider).success)
    .sort((a, b) => (order.get(a.provider as ProviderId) ?? 99) - (order.get(b.provider as ProviderId) ?? 99))
    .map((r) => {
      const id = r.provider as ProviderId;
      return {
        provider: id,
        providerName: getProvider(id)?.config.name ?? id,
        status: r.status,
        products: parseProducts(r.products),
        error: r.error,
        errorCode: ProviderErrorCodeSchema.nullable().catch(null).parse(r.errorCode),
        source: r.source,
        sourceUrl: r.sourceUrl,
        fetchMethod: r.fetchMethod,
        extractionMethod: r.extractionMethod,
        durationMs: r.durationMs,
        retrievedAt: r.retrievedAt?.toISOString() ?? null,
      };
    });

  const comparison = compareProducts(
    providers.flatMap((p) => p.products.map((product) => ({ provider: p.provider, product }))),
  );

  return {
    searchId: search.id,
    searchQuery: search.query,
    zipCode: search.zipCode,
    status: search.status,
    createdAt: search.createdAt.toISOString(),
    completedAt: search.completedAt?.toISOString() ?? null,
    providers,
    comparison,
  };
}

function parseProducts(json: unknown): Product[] {
  const parsed = z.array(ProductSchema).safeParse(json ?? []);
  return parsed.success ? parsed.data : [];
}
