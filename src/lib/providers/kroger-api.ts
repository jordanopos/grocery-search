import "server-only";
import { fetch as undiciFetch } from "undici";
import { z } from "zod";
import { ProviderError } from "@/lib/scraping/errors";
import { sleep } from "@/lib/scraping/rate-limiter";

/**
 * Kroger's official public API (https://developer.kroger.com). Free to use
 * with a registered app; returns real store prices for a location near a ZIP.
 */
const API = "https://api.kroger.com/v1";

const TokenSchema = z.object({ access_token: z.string(), expires_in: z.number() });

const LocationSchema = z.object({
  data: z.array(
    z.object({
      locationId: z.string(),
      name: z.string().nullish(),
      chain: z.string().nullish(),
    }),
  ),
});

const ProductsSchema = z.object({
  data: z.array(
    z.object({
      productId: z.string(),
      upc: z.string().nullish(),
      brand: z.string().nullish(),
      description: z.string(),
      productPageURI: z.string().nullish(),
      images: z
        .array(
          z.object({
            perspective: z.string().nullish(),
            featured: z.boolean().nullish(),
            sizes: z.array(z.object({ size: z.string().nullish(), url: z.string() })).nullish(),
          }),
        )
        .nullish(),
      items: z
        .array(
          z.object({
            size: z.string().nullish(),
            soldBy: z.string().nullish(),
            price: z.object({ regular: z.number().nullish(), promo: z.number().nullish() }).nullish(),
            inventory: z.object({ stockLevel: z.string().nullish() }).nullish(),
          }),
        )
        .nullish(),
    }),
  ),
});
export type KrogerProduct = z.infer<typeof ProductsSchema>["data"][number];

let token: { value: string; expiresAt: number } | null = null;
const locationCache = new Map<string, { id: string; name: string | null }>();

async function call(url: string, init: Parameters<typeof undiciFetch>[1], signal: AbortSignal) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await undiciFetch(url, { ...init, signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]) });
    if (res.status === 429 || res.status >= 500) {
      await sleep(500 * 2 ** attempt, signal);
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      throw new ProviderError("not_configured", "The Kroger API rejected the configured credentials.");
    }
    if (!res.ok) throw new ProviderError("http_error", `Kroger API returned HTTP ${res.status}.`, false, res.status);
    return res.json();
  }
  throw new ProviderError("http_error", "Kroger API kept failing after retries.", true);
}

async function getToken(clientId: string, secret: string, signal: AbortSignal): Promise<string> {
  if (token && token.expiresAt > Date.now() + 60_000) return token.value;
  const body = new URLSearchParams({ grant_type: "client_credentials", scope: "product.compact" });
  const json = await call(
    `${API}/connect/oauth2/token`,
    {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        authorization: "Basic " + Buffer.from(`${clientId}:${secret}`).toString("base64"),
      },
      body: body.toString(),
    },
    signal,
  );
  const t = TokenSchema.parse(json);
  token = { value: t.access_token, expiresAt: Date.now() + t.expires_in * 1000 };
  return token.value;
}

export async function krogerSearch(opts: {
  clientId: string;
  clientSecret: string;
  query: string;
  zipCode: string;
  signal: AbortSignal;
}): Promise<{ products: KrogerProduct[]; storeName: string | null; locationId: string }> {
  const access = await getToken(opts.clientId, opts.clientSecret, opts.signal);
  const headers = { authorization: `Bearer ${access}`, accept: "application/json" };

  let loc = locationCache.get(opts.zipCode);
  if (!loc) {
    const json = await call(
      `${API}/locations?filter.zipCode.near=${encodeURIComponent(opts.zipCode)}&filter.limit=1`,
      { headers },
      opts.signal,
    );
    const first = LocationSchema.parse(json).data[0];
    if (!first) throw new ProviderError("no_product_data", `No Kroger-family store found near ZIP ${opts.zipCode}.`);
    loc = { id: first.locationId, name: first.name ?? null };
    locationCache.set(opts.zipCode, loc);
  }

  // The API accepts at most 8 words in filter.term.
  const term = opts.query.split(/\s+/).slice(0, 8).join(" ");
  const json = await call(
    `${API}/products?filter.term=${encodeURIComponent(term)}&filter.locationId=${loc.id}&filter.limit=24`,
    { headers },
    opts.signal,
  );
  return { products: ProductsSchema.parse(json).data, storeName: loc.name, locationId: loc.id };
}

export function krogerImage(p: KrogerProduct): string | null {
  const imgs = p.images ?? [];
  const img = imgs.find((i) => i.featured) ?? imgs.find((i) => i.perspective === "front") ?? imgs[0];
  const sizes = img?.sizes ?? [];
  return (sizes.find((s) => s.size === "large") ?? sizes.find((s) => s.size === "medium") ?? sizes[0])?.url ?? null;
}
