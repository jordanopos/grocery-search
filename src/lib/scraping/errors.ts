import type { ProviderErrorCode } from "@/types/provider";

/** An error that maps to a clear provider-level message in the UI. */
export class ProviderError extends Error {
  constructor(
    public readonly code: ProviderErrorCode,
    message: string,
    public readonly retryable = false,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export function toProviderError(err: unknown): ProviderError {
  if (err instanceof ProviderError) return err;
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return new ProviderError("timeout", "The provider took too long to respond.", true);
    }
    return new ProviderError("internal", err.message);
  }
  return new ProviderError("internal", String(err));
}
