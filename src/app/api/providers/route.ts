import { NextResponse } from "next/server";
import { connection } from "next/server";
import { env } from "@/lib/env";
import { describeProviders } from "@/lib/providers/provider-registry";

/** GET /api/providers — configured providers, strategies and runtime settings. */
export async function GET() {
  await connection(); // read configuration at request time, not build time
  const cfg = env();
  return NextResponse.json({
    providers: describeProviders("Chobani Greek Yogurt", cfg.DEFAULT_ZIP_CODE),
    settings: {
      defaultZipCode: cfg.DEFAULT_ZIP_CODE,
      aiProvider: cfg.AI_PROVIDER,
      aiConfigured: cfg.AI_PROVIDER === "anthropic" ? !!cfg.ANTHROPIC_API_KEY : !!cfg.OPENAI_API_KEY,
      krogerApiConfigured: !!(cfg.KROGER_CLIENT_ID && cfg.KROGER_CLIENT_SECRET),
      respectRobotsTxt: cfg.RESPECT_ROBOTS_TXT,
      browserFallbackEnabled: cfg.ENABLE_BROWSER_FALLBACK,
      cacheTtlSeconds: cfg.CACHE_TTL_SECONDS,
    },
  });
}
