// Flush the outbox on reconnect: send batches in createdAt order,
// and remove a batch from the outbox only after the server confirms success.
// v113: transport failures are retried within one cycle with jittered
// exponential backoff (computeBackoff), up to MAX_ATTEMPTS attempts
// per batch; server contract answers (400/422/409, error name ContractError)
// are considered final and are not retried. Failed batch entries get status failed
// plus lastError. Failed entries older than 24 hours are dropped at the start of
// the cycle so the queue does not sit there forever.
// The function never rejects to the caller.
import type { OutboxEntry } from './outbox';
import { MAX_ATTEMPTS, computeBackoff } from './backoff';

export type FlushStatus = 'flushed' | 'failed' | 'empty';

export interface FlushDeps {
  listEntries: () => Promise<OutboxEntry[]>;
  sendBatch: (entries: OutboxEntry[], batchKey: string) => Promise<void>;
  clearBatch: (keys: string[]) => Promise<void>;
  onStatus?: (status: FlushStatus, remaining: number) => void;
  /** Delay before the next attempt (default setTimeout, injected for tests). */
  delay?: (ms: number) => Promise<void>;
  /** Maximum transport attempts per batch within one cycle (default MAX_ATTEMPTS). */
  maxAttempts?: number;
  /** Time source for the retention purge (default Date.now, injected for tests). */
  now?: () => number;
  /** Maximum age of a failed entry before it is dropped (default 24 hours). */
  retentionMs?: number;
  /** Jitter random source (default Math.random, injected for deterministic tests). */
  rng?: () => number;
  /** Delete entries by id from storage (retention purge; optional for in-memory tests). */
  deleteEntries?: (ids: string[]) => Promise<void>;
  /** Persist the marking result of one entry (status failed + lastError) to storage; optional. */
  persistEntry?: (entry: OutboxEntry) => Promise<void>;
}

/** Contract error marker: batchAdapter throws a final server answer that must not be retried. */
export const CONTRACT_ERROR_NAME = 'ContractError';

function isContractError(error: unknown): boolean {
  return error instanceof Error && error.name === CONTRACT_ERROR_NAME;
}

function defaultDelay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function flushOutbox(deps: FlushDeps): Promise<void> {
  try {
    const entries = await deps.listEntries();

    if (entries.length === 0) {
      deps.onStatus?.('empty', 0);
      return;
    }

    // v113 retention purge: failed entries older than retentionMs are dropped
    // from this cycle. Pending entries, young failed entries, and entries without a
    // status count as pending (defensive guard) and stay safe.
    const nowMs = deps.now?.() ?? Date.now();
    const retentionMs = deps.retentionMs ?? 24 * 60 * 60 * 1000;
    const expiredIds = new Set(
      entries
        .filter(
          (entry) =>
            (entry.status ?? 'pending') === 'failed' &&
            nowMs - entry.createdAt > retentionMs
        )
        .map((entry) => entry.id)
    );
    if (expiredIds.size > 0) {
      if (deps.deleteEntries) {
        await deps.deleteEntries([...expiredIds]);
      }
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        if (expiredIds.has(entries[i].id)) {
          entries.splice(i, 1);
        }
      }
      if (entries.length === 0) {
        deps.onStatus?.('empty', 0);
        return;
      }
    }

    // Group entries by batchKey.
    const groups = new Map<string, OutboxEntry[]>();
    for (const entry of entries) {
      const group = groups.get(entry.batchKey);
      if (group) {
        group.push(entry);
      } else {
        groups.set(entry.batchKey, [entry]);
      }
    }

    // Group order follows the smallest createdAt of each group,
    // and entries within a group are sorted by createdAt.
    const ordered = [...groups.entries()]
      .map(([batchKey, groupEntries]) => {
        const sorted = [...groupEntries].sort((a, b) => a.createdAt - b.createdAt);
        return { batchKey, entries: sorted, earliest: sorted[0].createdAt };
      })
      .sort((a, b) => a.earliest - b.earliest);

    const delay = deps.delay ?? defaultDelay;
    const maxAttempts = deps.maxAttempts ?? MAX_ATTEMPTS;
    const rng = deps.rng ?? Math.random;
    let clearedCount = 0;

    for (const group of ordered) {
      let attempt = 0;
      let sent = false;
      let contractFinal = false;
      // Retry only for transport failures. A contract error (name
      // ContractError) is a final server answer: stop without
      // incrementing attempt and without waiting for backoff.
      while (attempt < maxAttempts) {
        try {
          await deps.sendBatch(group.entries, group.batchKey);
          sent = true;
          break;
        } catch (error) {
          if (isContractError(error)) {
            contractFinal = true;
            break;
          }
          attempt += 1;
          if (attempt < maxAttempts) {
            await delay(computeBackoff(attempt, rng));
          }
        }
      }

      if (sent) {
        await deps.clearBatch([group.batchKey]);
        clearedCount += group.entries.length;
        continue;
      }

      // Batch failed: mark entries with status failed + a brief lastError,
      // stop the cycle, and keep this batch and every later batch in the outbox
      // (at-least-once is preserved).
      const lastError = contractFinal
        ? 'final server answer: contract ' + group.batchKey
        : 'failed ' + attempt + 'x transport: ' + group.batchKey;
      for (const entry of group.entries) {
        entry.status = 'failed';
        entry.lastError = lastError;
        // Persist the marking to storage (v113): without this, the failed status
        // exists only in memory and the retention purge never sees that entry.
        // Failing to persist one entry does not stop the marking cycle.
        try {
          await deps.persistEntry?.(entry);
        } catch {
          // Ignore: the in-memory marking still applies for this cycle.
        }
      }
      deps.onStatus?.('failed', entries.length - clearedCount);
      return;
    }

    deps.onStatus?.('flushed', 0);
  } catch {
    // This function never rejects to the caller.
    // A listEntries failure is left without a status because the outbox could not be read.
  }
}
