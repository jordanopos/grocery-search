# Grocery Compare

Search a grocery product once and compare prices from Walmart, Kroger, ALDI, Target, DoorDash and Instacart.

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 · shadcn/ui · PostgreSQL + Prisma 7 · Zod 4 · Claude or OpenAI for structured extraction.

## Quick start

```bash
cp .env.example .env              # then fill in DATABASE_URL and an AI key
npm install
npx prisma migrate dev            # creates the tables
npm run dev                       # http://localhost:3000
npm test                          # unit tests
```

## How a search works

1. `POST /api/search` validates the query and ZIP, creates a `Search` row with one `ProviderResult` per provider, and returns `202 { searchId }`. An identical in-flight search (same query and ZIP) is reused.
2. A background job (in-process queue, `src/lib/search/job-queue.ts`) runs **all six providers concurrently**. Each provider has its own timeout, and a failure only affects that provider's row.
3. The page polls `GET /api/search/[searchId]` and shows each provider's results as soon as they're ready.

Per-provider pipeline (`src/lib/providers/scraping-adapter.ts`):

```
robots.txt check → raw-content cache → HTTP fetch (undici, retries + backoff, per-host rate limit)
  → bot-check detection (reported as "blocked", never bypassed)
  → HTML reduction (embedded JSON product objects, ~1 MB → ~5–25 KB)
  → [browser fallback for client-rendered pages, optional]
  → AI extraction with JSON-schema structured output (Zod)
  → grounding check: every price/size/URL/rating must appear in the source, else null
  → normalization in code: price parsing, size parsing, unit prices, availability
```

Kroger uses its official API instead (prices for the store nearest the ZIP, no AI).

### Avoiding hallucinations

- The model copies text and never calculates. Prices come back as strings (`"$6.99"`) and are parsed in code. Unit prices are never requested from the model.
- `src/lib/ai/grounding.ts` checks every returned value against the content the model was given. A product whose name isn't in the source is dropped. A price, size, URL or rating that isn't in the source is set to `null`.
- Responses are validated with Zod twice: the extraction schema, then the public `ProductSchema`, which allows only http(s) URLs.
- If a provider can't be retrieved, it shows an error. Results are never invented.

### Comparison rules (`src/lib/comparison/`)

- Sizes are parsed into oz / fl oz / count, including multipacks (`5.3 oz, 4 Pack`), gallons, grams and dozens. Meat and produce are priced per lb, eggs per egg.
- Products are only "equivalent" if they share the same defining attributes: lean ratio (93/7 ≠ 80/20), fat level, flavor, organic, egg grade/style, boneless/skinless.
- **Cheapest equivalent** and **best deal** are only declared for equivalent products found at 2 or more stores. Otherwise the UI explains why there's no winner.

## Provider findings (tested Dec 2026 with plain HTTP from ZIP 53211)

| Provider | Plain HTTP result | Product data | robots.txt (generic crawler) |
|---|---|---|---|
| Walmart | 200, server-rendered | `__NEXT_DATA__`, includes prices | `Disallow: /search` |
| Kroger | inconsistent: 403 Akamai "Access Denied" or 200 with server-rendered text | page text (AI reads it) | robots.txt returns 403, which RFC 9309 treats as "no restrictions". **Official API recommended** |
| ALDI | spec URL `/results?q=` returns 404. `/store/aldi/s?k=` returns 200 | results load client-side: needs browser fallback | `Disallow: /` |
| Target | 200, but products are rendered client-side | needs browser fallback | `Disallow: /s?` |
| DoorDash | 403 Cloudflare managed challenge | — | robots.txt also behind challenge |
| Instacart | 200 | URL-encoded Apollo JSON with prices | `Disallow: /` |

With `RESPECT_ROBOTS_TXT=true` (the default, per the spec), only **Kroger** can return results: through its official API, or through its website when the site lets the request through. The other stores show a clear "Not permitted (robots.txt)" or "Blocked" status. Whether to turn robots.txt off for Walmart, ALDI and Instacart is your decision, along with the sites' terms of service. DoorDash and Kroger's website block automated access, and this app does not try to get around that.

## API

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/search` | Body `{ "query": "Chobani Greek Yogurt", "zipCode": "53211" }` → `202 { searchId, pollUrl }` |
| `GET` | `/api/search/[searchId]` | Search status, per-provider results, and the comparison summary |
| `GET` | `/api/providers` | Provider config, example URLs, strategy, notes, runtime settings |

## Adding a provider

1. Create `src/lib/providers/<name>.adapter.ts` extending `ScrapingProviderAdapter` (or implement `ProviderAdapter` directly for an API).
2. Add its id to `ProviderIdSchema` in `src/types/provider.ts`.
3. Register it in `src/lib/providers/provider-registry.ts`, and add a URL test.

## Production notes

- The job queue, rate limiter and in-flight dedup are in-process (one Node server). For multiple instances or serverless, use a durable queue (Workflow SDK, pg-boss, BullMQ) and Redis for rate limits. The job function stays the same.
- API keys are read only in server modules (`import "server-only"`) and never reach the browser.
