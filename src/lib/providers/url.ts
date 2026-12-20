/**
 * Encodes a search term for use in a URL path or query value. Spaces become
 * %20 (not "+") so the same encoding works in paths and query strings.
 */
export function encodeTerm(term: string): string {
  return encodeURIComponent(term.replace(/\s+/g, " ").trim());
}

/** Builds `base?k1=v1&k2=v2`, skipping undefined values. Values are pre-encoded. */
export function withQuery(base: string, params: Record<string, string | undefined>): string {
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${v}`)
    .join("&");
  return qs ? `${base}?${qs}` : base;
}
