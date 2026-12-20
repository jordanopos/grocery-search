/**
 * Recognizes anti-bot interstitials, CAPTCHA pages and access-denied pages.
 * When one is detected the provider reports a "blocked" error. The app never
 * tries to solve or get around these protections.
 */
const BLOCK_MARKERS: { pattern: RegExp; label: string }[] = [
  { pattern: /<title>\s*Access Denied\s*<\/title>/i, label: "Access Denied (Akamai)" },
  { pattern: /<title>\s*Just a moment\.\.\.\s*<\/title>/i, label: "Cloudflare challenge" },
  { pattern: /challenges\.cloudflare\.com\/turnstile|_cf_chl_opt/i, label: "Cloudflare challenge" },
  { pattern: /id=["']px-captcha["']|perimeterx\.net\/.*captcha/i, label: "PerimeterX CAPTCHA" },
  { pattern: /<title>\s*Robot or human\?\s*<\/title>/i, label: "Bot check" },
  { pattern: /geo\.captcha-delivery\.com|datadome\.co\/captcha/i, label: "DataDome CAPTCHA" },
  { pattern: /<title>[^<]*(Attention Required|Pardon Our Interruption)[^<]*<\/title>/i, label: "Bot check" },
];

export interface BlockCheck {
  blocked: boolean;
  reason?: string;
}

export function detectBlock(status: number, finalUrl: string, html: string): BlockCheck {
  if (/\/blocked(\?|$)/.test(new URL(finalUrl).pathname + "?")) {
    return { blocked: true, reason: "redirected to a bot-check page" };
  }
  // Only inspect the head of the document: real result pages can mention
  // "captcha" in unrelated scripts further down.
  const head = html.slice(0, 20_000);
  for (const m of BLOCK_MARKERS) {
    if (m.pattern.test(head)) return { blocked: true, reason: m.label };
  }
  if (status === 401 || status === 403) {
    return { blocked: true, reason: `HTTP ${status}` };
  }
  return { blocked: false };
}
