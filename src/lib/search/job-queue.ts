import "server-only";
import { logger } from "@/lib/logger";

/**
 * In-process job queue with a concurrency limit. Searches run in the
 * background; clients poll GET /api/search/[id] for progress, so no HTTP
 * request is held open while providers are scraped.
 *
 * Suitable for a single Node.js server. For multi-instance or serverless
 * deployments, swap this for a durable queue (e.g. Workflow SDK, BullMQ,
 * pg-boss) — the job function is unchanged.
 */
type Job = { id: string; run: () => Promise<void> };

interface QueueState {
  running: number;
  pending: Job[];
  active: Set<string>;
}

const MAX_CONCURRENT_JOBS = 4;
const g = globalThis as unknown as { __searchQueue?: QueueState };
const state: QueueState = (g.__searchQueue ??= { running: 0, pending: [], active: new Set() });

export function enqueue(id: string, run: () => Promise<void>): void {
  if (state.active.has(id)) return;
  state.active.add(id);
  state.pending.push({ id, run });
  drain();
}

export function isQueued(id: string): boolean {
  return state.active.has(id);
}

function drain() {
  while (state.running < MAX_CONCURRENT_JOBS && state.pending.length > 0) {
    const job = state.pending.shift()!;
    state.running++;
    job
      .run()
      .catch((err) => logger.error("job failed", { jobId: job.id, err: String(err) }))
      .finally(() => {
        state.running--;
        state.active.delete(job.id);
        drain();
      });
  }
}
