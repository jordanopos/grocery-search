import "server-only";
import { z } from "zod";

const bool = (def: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? def : v === "true" || v === "1"));

const int = (def: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v ? Number.parseInt(v, 10) : def))
    .pipe(z.number().int().nonnegative());

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== "" ? v.trim() : undefined));

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  AI_PROVIDER: z.enum(["anthropic", "openai"]).default("anthropic"),
  AI_MODEL: optionalString,
  ANTHROPIC_API_KEY: optionalString,
  OPENAI_API_KEY: optionalString,
  KROGER_CLIENT_ID: optionalString,
  KROGER_CLIENT_SECRET: optionalString,
  DEFAULT_ZIP_CODE: z.string().regex(/^\d{5}$/).default("53211"),
  CACHE_TTL_SECONDS: int(3600),
  RAW_CACHE_TTL_SECONDS: int(900),
  RESPECT_ROBOTS_TXT: bool(true),
  ENABLE_BROWSER_FALLBACK: bool(false),
  PROVIDER_TIMEOUT_MS: int(45_000),
  HTTP_TIMEOUT_MS: int(15_000),
  HTTP_MAX_RETRIES: int(2),
  SEARCH_RATE_LIMIT_PER_MINUTE: int(10),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

/** Server-side configuration. Never import this from client components. */
export function env(): Env {
  cached ??= EnvSchema.parse(process.env);
  return cached;
}
