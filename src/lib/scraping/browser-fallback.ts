import "server-only";
import { env } from "@/lib/env";
import type { Logger } from "@/lib/logger";
import { detectBlock } from "./block-detection";
import { ProviderError } from "./errors";
import { DEFAULT_USER_AGENT, type FetchedPage } from "./http-client";

// Minimal structural types so Playwright stays an optional dependency.
interface PwResponse { status(): number }
interface PwPage {
  goto(url: string, o: { waitUntil: string; timeout: number }): Promise<PwResponse | null>;
  waitForSelector(sel: string, o: { timeout: number }): Promise<unknown>;
  waitForLoadState(state: string, o: { timeout: number }): Promise<unknown>;
  content(): Promise<string>;
  url(): string;
}
interface PwBrowser {
  newPage(o: { userAgent: string; locale: string }): Promise<PwPage>;
  close(): Promise<void>;
}
interface PlaywrightModule { chromium: { launch(o: { headless: boolean }): Promise<PwBrowser> } }

/**
 * Headless-browser retrieval for pages that render their product list with
 * JavaScript. Only used when ENABLE_BROWSER_FALLBACK=true and Playwright is
 * installed (`npm i playwright && npx playwright install chromium`).
 * Block pages are reported as errors, exactly like the HTTP path.
 */
export async function fetchWithBrowser(
  url: string,
  opts: { timeoutMs?: number; waitForSelector?: string; log?: Logger } = {},
): Promise<FetchedPage> {
  if (!env().ENABLE_BROWSER_FALLBACK) {
    throw new ProviderError(
      "browser_required",
      "This site renders its results with JavaScript. Enable the browser fallback (ENABLE_BROWSER_FALLBACK=true) to retrieve them.",
    );
  }

  let playwright: PlaywrightModule;
  try {
    const name = "playwright";
    playwright = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ name);
  } catch {
    throw new ProviderError(
      "not_configured",
      "Browser fallback is enabled but Playwright is not installed. Run: npm i playwright && npx playwright install chromium",
    );
  }

  const browser = await playwright.chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ userAgent: DEFAULT_USER_AGENT, locale: "en-US" });
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: opts.timeoutMs ?? 30_000 });
    if (opts.waitForSelector) {
      await page.waitForSelector(opts.waitForSelector, { timeout: 10_000 }).catch(() => undefined);
    } else {
      await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => undefined);
    }
    const html = await page.content();
    const status = res?.status() ?? 0;
    const block = detectBlock(status, page.url(), html);
    if (block.blocked) {
      throw new ProviderError("blocked", `The site refused automated access (${block.reason}).`, false, status);
    }
    opts.log?.debug("browser fetch", { url, status, bytes: html.length });
    return { url, finalUrl: page.url(), status, html };
  } finally {
    await browser.close();
  }
}
