import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { checkRateLimit, clientKey } from "@/lib/api/rate-limit";
import { startSearch } from "@/lib/search/search-service";
import { SearchRequestSchema } from "@/lib/validation/search-schema";

/**
 * POST /api/search — starts an asynchronous search across all providers.
 * Responds 202 with a searchId; poll GET /api/search/[searchId] for progress.
 */
export async function POST(request: NextRequest) {
  const limit = checkRateLimit(clientKey(request.headers), env().SEARCH_RATE_LIMIT_PER_MINUTE);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many searches. Please wait a moment." },
      { status: 429, headers: { "retry-after": String(limit.retryAfterSec) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be JSON." }, { status: 400 });
  }
  const parsed = SearchRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid search request.", issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) },
      { status: 400 },
    );
  }

  try {
    const { searchId, deduplicated } = await startSearch(parsed.data.query, parsed.data.zipCode);
    return NextResponse.json(
      { searchId, status: "pending", deduplicated, pollUrl: `/api/search/${searchId}` },
      { status: 202 },
    );
  } catch (err) {
    logger.error("failed to start search", { err: String(err) });
    return NextResponse.json({ error: "Could not start the search." }, { status: 500 });
  }
}
