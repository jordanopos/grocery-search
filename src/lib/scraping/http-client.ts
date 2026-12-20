import "server-only";
import { Agent, fetch as undiciFetch } from "undici";
import { env } from "@/lib/env";
import type { Logger } from "@/lib/logger";
import { detectBlock } from "./block-detection";
import { ProviderError } from "./errors";
import { sleep, waitForSlot } from "./rate-limiter";

export const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const agent = new Agent({ connections: 16, keepAliveTimeout: 10_000, connect: { timeout: 10_000 } });

export interface FetchedPage {
  url: string;
  finalUrl: string;
  status: number;
  html: string;
}

export interface FetchOptions {
  minIntervalMs?: number;
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  log?: Logger;
}

const MAX_BODY_BYTES = 8 * 1024 * 1024;

/**
 * Browserless HTTP retrieval with timeouts, per-host rate limiting and
 * exponential backoff. Retries only transient failures (network errors,
 * timeouts, 429, 5xx); a block page is reported immediately and never retried.
 */
export async function fetchPage(url: string, opts: FetchOptions = {}): Promise<FetchedPage> {
  const cfg = env();
  const retries = opts.retries ?? cfg.HTTP_MAX_RETRIES;
  const timeoutMs = opts.timeoutMs ?? cfg.HTTP_TIMEOUT_MS;
  const host = new URL(url).host;
  let lastError: ProviderError | undefined;

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      const backoff = Math.min(8_000, 500 * 2 ** (attempt - 1)) + Math.random() * 250;
      await sleep(lastError?.status === 429 ? Math.max(backoff, 2_000) : backoff, opts.signal);
    }
    await waitForSlot(host, opts.minIntervalMs ?? 1_000, opts.signal);
    const started = Date.now();
    try {
      const signal = opts.signal
        ? AbortSignal.any([opts.signal, AbortSignal.timeout(timeoutMs)])
        : AbortSignal.timeout(timeoutMs);
      const res = await undiciFetch(url, {
        dispatcher: agent,
        redirect: "follow",
        signal,
        headers: {
          "user-agent": DEFAULT_USER_AGENT,
          accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "accept-language": "en-US,en;q=0.9",
          ...opts.headers,
        },
      });
      const html = await readBody(res);
      opts.log?.debug("http fetch", { url, status: res.status, ms: Date.now() - started, bytes: html.length, attempt });

      const block = detectBlock(res.status, res.url || url, html);
      if (block.blocked) {
        throw new ProviderError(
          "blocked",
          `The site refused automated access (${block.reason}). Results are not available without bypassing its bot protection, which this app does not do.`,
          false,
          res.status,
        );
      }
      if (res.status === 429 || res.status >= 500) {
        throw new ProviderError("http_error", `The site returned HTTP ${res.status}.`, true, res.status);
      }
      if (res.status === 404) {
        throw new ProviderError("http_error", "The search page was not found (HTTP 404). The provider URL pattern may have changed.", false, 404);
      }
      if (res.status >= 400) {
        throw new ProviderError("http_error", `The site returned HTTP ${res.status}.`, false, res.status);
      }
      return { url, finalUrl: res.url || url, status: res.status, html };
    } catch (err) {
      lastError = classify(err);
      opts.log?.warn("http fetch failed", { url, attempt, code: lastError.code, msg: lastError.message });
      if (!lastError.retryable || opts.signal?.aborted) throw lastError;
    }
  }
  throw lastError ?? new ProviderError("network", "Request failed.");
}

async function readBody(res: Awaited<ReturnType<typeof undiciFetch>>): Promise<string> {
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_BODY_BYTES) {
    await res.body?.cancel();
    throw new ProviderError("http_error", "The page is too large to process.");
  }
  const text = await res.text();
  return text.length > MAX_BODY_BYTES ? text.slice(0, MAX_BODY_BYTES) : text;
}

function classify(err: unknown): ProviderError {
  if (err instanceof ProviderError) return err;
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return new ProviderError("timeout", "The site did not respond in time.", true);
    }
    return new ProviderError("network", `Network error: ${err.message}`, true);
  }
  return new ProviderError("network", "Network error.", true);
}
