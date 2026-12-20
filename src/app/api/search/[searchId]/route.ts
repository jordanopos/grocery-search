import { NextResponse, type NextRequest } from "next/server";
import { getSearch } from "@/lib/search/search-service";
import { SearchIdSchema } from "@/lib/validation/search-schema";

/** GET /api/search/[searchId] — current state of a search, with per-provider progress. */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/search/[searchId]">) {
  const { searchId } = await ctx.params;
  if (!SearchIdSchema.safeParse(searchId).success) {
    return NextResponse.json({ error: "Invalid search id." }, { status: 400 });
  }
  const search = await getSearch(searchId);
  if (!search) return NextResponse.json({ error: "Search not found." }, { status: 404 });
  return NextResponse.json(search, { headers: { "cache-control": "no-store" } });
}
