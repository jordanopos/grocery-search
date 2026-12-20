import "server-only";
import { fetch as undiciFetch } from "undici";
import { env } from "@/lib/env";
import { DEFAULT_USER_AGENT } from "./http-client";
import { ProviderError } from "./errors";
import { isAllowed, parseRobots, type RobotsRules } from "./robots";

const TTL_MS = 6 * 60 * 60 * 1000;
const cache = new Map<string, { rules: RobotsRules | "allow-all" | "disallow-all"; at: number }>();

async function loadRules(origin: string) {
  const hit = cache.get(origin);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.rules;
  let rules: RobotsRules | "allow-all" | "disallow-all";
  try {
    const res = await undiciFetch(`${origin}/robots.txt`, {
      headers: { "user-agent": DEFAULT_USER_AGENT },
      signal: AbortSignal.timeout(8_000),
    });
    const text = await res.text();
    if (res.status >= 500) rules = "disallow-all"; // RFC 9309: unreachable => assume disallowed
    else if (res.status >= 400 || !/user-agent/i.test(text)) rules = "allow-all"; // unavailable => no restrictions
    else rules = parseRobots(text, "*");
  } catch {
    rules = "disallow-all";
  }
  cache.set(origin, { rules, at: Date.now() });
  return rules;
}

/** Throws a `robots_disallowed` ProviderError if robots.txt forbids the URL. */
export async function assertRobotsAllowed(url: string): Promise<void> {
  if (!env().RESPECT_ROBOTS_TXT) return;
  const u = new URL(url);
  const rules = await loadRules(u.origin);
  const allowed =
    rules === "allow-all" ? true : rules === "disallow-all" ? false : isAllowed(rules, u.pathname + u.search);
  if (!allowed) {
    throw new ProviderError(
      "robots_disallowed",
      `${u.host}/robots.txt does not allow automated access to this search page, so it was not requested.`,
    );
  }
}
