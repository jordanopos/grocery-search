/**
 * Per-host politeness limiter: requests to the same host are spaced at least
 * `minIntervalMs` apart, across all concurrent searches in this process.
 */
const nextSlot = new Map<string, number>();

export async function waitForSlot(host: string, minIntervalMs: number, signal?: AbortSignal) {
  const now = Date.now();
  const slot = Math.max(now, nextSlot.get(host) ?? 0);
  nextSlot.set(host, slot + minIntervalMs);
  const wait = slot - now;
  if (wait > 0) await sleep(wait, signal);
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
