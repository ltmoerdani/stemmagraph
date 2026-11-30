// flushOutbox tests with purely in-memory deps: never touches idb,
// the entries array is manipulated directly by the flushDepsOver helper.
// v113: new cases cover retry backoff, the MAX_ATTEMPTS limit, contract errors,
// and the 24-hour retention purge.
import { describe, it, expect } from 'vitest';
import { flushOutbox, type FlushDeps, type FlushStatus } from './flush';
import { MAX_ATTEMPTS } from './backoff';
import type { OutboxEntry } from './outbox';

const HOUR = 60 * 60 * 1000;

function makeEntry(
  id: string,
  batchKey: string,
  createdAt: number,
  extra: Partial<OutboxEntry> = {}
): OutboxEntry {
  return { id, batchKey, kind: 'member.add', memberId: 'member-' + id, createdAt, ...extra };
}

interface StatusRecord {
  status: FlushStatus;
  remaining: number;
}

// Helper: real deps that manipulate the same (mutable) entries array.
// A sendBatch that fails on transport is recorded in attempts, not in sendCalls.
function flushDepsOver(entries: OutboxEntry[], now: () => number = () => 0) {
  const statusLog: StatusRecord[] = [];
  const sendCalls: Array<{ entries: OutboxEntry[]; batchKey: string }> = [];
  const attempts: string[] = [];
  const clearedCalls: string[][] = [];
  const delays: number[] = [];
  const deletedIds: string[][] = [];
  const persistedEntries: OutboxEntry[] = [];
  const failedKeys = new Set<string>();
  const contractKeys = new Set<string>();

  const deps: FlushDeps = {
    listEntries: async () => [...entries],
    sendBatch: async (batchEntries, batchKey) => {
      attempts.push(batchKey);
      if (failedKeys.has(batchKey)) {
        throw new Error('transport failed: ' + batchKey);
      }
      if (contractKeys.has(batchKey)) {
        const error = new Error('contract: ' + batchKey);
        error.name = 'ContractError';
        throw error;
      }
      sendCalls.push({ entries: batchEntries, batchKey });
    },
    clearBatch: async (keys) => {
      clearedCalls.push(keys);
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        if (keys.includes(entries[i].batchKey)) {
          entries.splice(i, 1);
        }
      }
    },
    onStatus: (status, remaining) => {
      statusLog.push({ status, remaining });
    },
    delay: async (ms) => {
      delays.push(ms);
    },
    now,
    rng: () => 1,
    deleteEntries: async (ids) => {
      deletedIds.push(ids);
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        if (ids.includes(entries[i].id)) {
          entries.splice(i, 1);
        }
      }
    },
    persistEntry: async (entry) => {
      persistedEntries.push({ ...entry });
    },
  };

  return {
    deps,
    statusLog,
    sendCalls,
    attempts,
    clearedCalls,
    delays,
    deletedIds,
    persistedEntries,
    failBatch(batchKey: string) {
      failedKeys.add(batchKey);
    },
    failContract(batchKey: string) {
      contractKeys.add(batchKey);
    },
  };
}

describe('flushOutbox (v112 existing behaviour)', () => {
  it('empty outbox: status empty remaining 0, sendBatch and clearBatch are not called', async () => {
    const h = flushDepsOver([]);

    await flushOutbox(h.deps);

    expect(h.statusLog).toEqual([{ status: 'empty', remaining: 0 }]);
    expect(h.sendCalls).toHaveLength(0);
    expect(h.clearedCalls).toHaveLength(0);
  });

  it('one successful batch: sendBatch once with the entries and correct batchKey, clearBatch [batchKey], flushed remaining 0', async () => {
    const entries = [makeEntry('e1', 'b1', 1), makeEntry('e2', 'b1', 2)];
    const h = flushDepsOver(entries);

    await flushOutbox(h.deps);

    expect(h.sendCalls).toHaveLength(1);
    expect(h.sendCalls[0].batchKey).toBe('b1');
    expect(h.sendCalls[0].entries.map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(h.clearedCalls).toEqual([['b1']]);
    expect(h.statusLog).toEqual([{ status: 'flushed', remaining: 0 }]);
    expect(entries).toHaveLength(0);
  });

  it('transport fails on the only batch: retries until MAX_ATTEMPTS, clearBatch is not called, failed remaining = entry count', async () => {
    const entries = [
      makeEntry('e1', 'b1', 1),
      makeEntry('e2', 'b1', 2),
      makeEntry('e3', 'b1', 3),
    ];
    const h = flushDepsOver(entries);
    h.failBatch('b1');

    await flushOutbox(h.deps);

    expect(h.attempts).toHaveLength(MAX_ATTEMPTS);
    expect(h.clearedCalls).toHaveLength(0);
    expect(h.statusLog).toEqual([{ status: 'failed', remaining: 3 }]);
    expect(entries.map((e) => e.id)).toEqual(['e1', 'e2', 'e3']);
    expect(entries[0].status).toBe('failed');
  });

  it('first batch succeeds, second fails: clearBatch only for the first batch, remaining = second batch entries, sendBatch order follows createdAt', async () => {
    const entries = [
      makeEntry('a1', 'batch-a', 1),
      makeEntry('a2', 'batch-a', 2),
      makeEntry('b1', 'batch-b', 10),
      makeEntry('b2', 'batch-b', 11),
      makeEntry('b3', 'batch-b', 12),
    ];
    const h = flushDepsOver(entries);
    h.failBatch('batch-b');

    await flushOutbox(h.deps);

    // batch-a succeeds once; batch-b is retried up to MAX_ATTEMPTS and then stops.
    expect(h.attempts[0]).toBe('batch-a');
    expect(h.attempts.filter((k) => k === 'batch-b')).toHaveLength(MAX_ATTEMPTS);
    expect(h.clearedCalls).toEqual([['batch-a']]);
    expect(h.statusLog).toEqual([{ status: 'failed', remaining: 3 }]);
    expect(entries.map((e) => e.id).sort()).toEqual(['b1', 'b2', 'b3']);
    expect(entries[0].status).toBe('failed');
  });

  it('grouping: 3 entries with the same batchKey given in random input order are sent as one call ordered by createdAt', async () => {
    const entries = [makeEntry('e3', 'b1', 30), makeEntry('e1', 'b1', 10), makeEntry('e2', 'b1', 20)];
    const h = flushDepsOver(entries);

    await flushOutbox(h.deps);

    expect(h.sendCalls).toHaveLength(1);
    expect(h.sendCalls[0].entries.map((e) => e.id)).toEqual(['e1', 'e2', 'e3']);
    expect(h.statusLog).toEqual([{ status: 'flushed', remaining: 0 }]);
  });

  it('two different batchKeys are sent as two consecutive calls ordered by the smallest createdAt of each group', async () => {
    const entries = [
      makeEntry('z1', 'batch-z', 50),
      makeEntry('a1', 'batch-a', 5),
      makeEntry('z2', 'batch-z', 51),
    ];
    const h = flushDepsOver(entries);

    await flushOutbox(h.deps);

    expect(h.sendCalls.map((c) => c.batchKey)).toEqual(['batch-a', 'batch-z']);
    expect(h.clearedCalls).toEqual([['batch-a'], ['batch-z']]);
    expect(h.statusLog).toEqual([{ status: 'flushed', remaining: 0 }]);
  });

  it('onStatus not provided: does not throw, the flow still runs through to clearBatch', async () => {
    const entries = [makeEntry('e1', 'b1', 1)];
    const deps: FlushDeps = {
      listEntries: async () => [...entries],
      sendBatch: async () => undefined,
      clearBatch: async (keys) => {
        for (let i = entries.length - 1; i >= 0; i -= 1) {
          if (keys.includes(entries[i].batchKey)) {
            entries.splice(i, 1);
          }
        }
      },
      delay: async () => undefined,
    };

    await expect(flushOutbox(deps)).resolves.toBeUndefined();
    expect(entries).toHaveLength(0);
  });
});

describe('flushOutbox transport retry v113', () => {
  it('transport fails then succeeds: retry with backoff, clearBatch still runs, flushed', async () => {
    const entries = [makeEntry('e1', 'b1', 1)];
    const h = flushDepsOver(entries);
    let calls = 0;
    const original = h.deps.sendBatch;
    h.deps.sendBatch = async (batchEntries, batchKey) => {
      calls += 1;
      if (calls === 1) {
        throw new Error('transport failed once');
      }
      return original(batchEntries, batchKey);
    };

    await flushOutbox(h.deps);

    // The first call throws before being recorded in attempts; only the
    // second attempt reaches the original sendBatch and is recorded.
    expect(calls).toBe(2);
    expect(h.attempts).toHaveLength(1);
    expect(h.delays).toEqual([1000]);
    expect(h.clearedCalls).toEqual([['b1']]);
    expect(h.statusLog).toEqual([{ status: 'flushed', remaining: 0 }]);
    expect(entries).toHaveLength(0);
  });

  it('MAX_ATTEMPTS transport failures: stops, the batch stays in the outbox, status failed + lastError, remaining correct', async () => {
    const entries = [
      makeEntry('e1', 'b1', 1),
      makeEntry('e2', 'b1', 2),
      makeEntry('e3', 'b2', 10),
    ];
    const h = flushDepsOver(entries);
    h.failBatch('b1');

    await flushOutbox(h.deps);

    expect(h.attempts).toHaveLength(MAX_ATTEMPTS);
    expect(h.attempts.every((k) => k === 'b1')).toBe(true);
    // Backoff between attempts: 4 delays (after attempts 1..4), attempts 1..4.
    expect(h.delays).toEqual([1000, 2000, 4000, 8000]);
    expect(h.clearedCalls).toHaveLength(0);
    expect(h.statusLog).toEqual([{ status: 'failed', remaining: 3 }]);
    expect(entries.map((e) => e.id)).toEqual(['e1', 'e2', 'e3']);
    expect(entries[0].status).toBe('failed');
    expect(entries[0].lastError).toContain('b1');
  });

  it('contract error 4xx: not retried, attempt count unchanged, no delay, the batch stays in the outbox', async () => {
    const entries = [makeEntry('e1', 'b1', 1)];
    const h = flushDepsOver(entries);
    h.failContract('b1');

    await flushOutbox(h.deps);

    expect(h.attempts).toEqual(['b1']);
    expect(h.delays).toEqual([]);
    expect(h.clearedCalls).toHaveLength(0);
    expect(h.statusLog).toEqual([{ status: 'failed', remaining: 1 }]);
    expect(entries).toHaveLength(1);
    expect(entries[0].status).toBe('failed');
    expect(entries[0].lastError).toContain('contract');
  });

  it('retry backoff follows attempt order: the delay of attempt n = computeBackoff(n)', async () => {
    const entries = [makeEntry('e1', 'b1', 1)];
    const h = flushDepsOver(entries);
    let calls = 0;
    const original = h.deps.sendBatch;
    h.deps.sendBatch = async (batchEntries, batchKey) => {
      calls += 1;
      if (calls <= 3) {
        throw new Error('transport failed three times');
      }
      return original(batchEntries, batchKey);
    };

    await flushOutbox(h.deps);

    expect(h.delays).toEqual([1000, 2000, 4000]);
    expect(h.statusLog).toEqual([{ status: 'flushed', remaining: 0 }]);
  });

  it('persistEntry is called per entry with status failed and lastError containing the batchKey when MAX_ATTEMPTS is exhausted', async () => {
    const entries = [
      makeEntry('e1', 'b1', 1),
      makeEntry('e2', 'b1', 2),
    ];
    const h = flushDepsOver(entries);
    h.failBatch('b1');

    await flushOutbox(h.deps);

    expect(h.attempts).toHaveLength(MAX_ATTEMPTS);
    expect(h.statusLog).toEqual([{ status: 'failed', remaining: 2 }]);
    expect(h.persistedEntries).toHaveLength(2);
    expect(h.persistedEntries.map((e) => e.id).sort()).toEqual(['e1', 'e2']);
    for (const persisted of h.persistedEntries) {
      expect(persisted.status).toBe('failed');
      expect(persisted.lastError).toContain('b1');
    }
  });

  it('persistEntry throws: the cycle still runs, in-memory marking is still set, the flush is not aborted', async () => {
    const entries = [makeEntry('e1', 'b1', 1)];
    const h = flushDepsOver(entries);
    h.failBatch('b1');
    h.deps.persistEntry = async () => {
      throw new Error('idb error');
    };

    await expect(flushOutbox(h.deps)).resolves.toBeUndefined();

    expect(h.statusLog).toEqual([{ status: 'failed', remaining: 1 }]);
    expect(entries[0].status).toBe('failed');
    expect(entries[0].lastError).toContain('b1');
  });

  it('persistEntry not provided: failed marking still runs without error (optional)', async () => {
    const entries = [makeEntry('e1', 'b1', 1)];
    const h = flushDepsOver(entries);
    h.failBatch('b1');
    delete h.deps.persistEntry;

    await expect(flushOutbox(h.deps)).resolves.toBeUndefined();

    expect(h.statusLog).toEqual([{ status: 'failed', remaining: 1 }]);
    expect(entries[0].status).toBe('failed');
  });
});

describe('flushOutbox retention purge v113', () => {
  it('failed 25 hours is dropped at the start of the cycle, pending 25 hours and failed 23 hours are safe', async () => {
    const NOW = 100 * HOUR;
    const entries = [
      makeEntry('old-failed', 'b1', NOW - 25 * HOUR, { status: 'failed' }),
      makeEntry('young-failed', 'b2', NOW - 23 * HOUR, { status: 'failed' }),
      makeEntry('old-pending', 'b3', NOW - 25 * HOUR),
    ];
    const h = flushDepsOver(entries, () => NOW);

    await flushOutbox(h.deps);

    expect(h.deletedIds).toEqual([['old-failed']]);
    // The send order follows createdAt: b3 (25 hours ago) before b2 (23 hours).
    expect(h.sendCalls.map((c) => c.batchKey)).toEqual(['b3', 'b2']);
    expect(h.statusLog).toEqual([{ status: 'flushed', remaining: 0 }]);
    // Both remaining batches are sent successfully and then cleared from the outbox.
    expect(entries).toHaveLength(0);
  });

  it('all entries failed and expired: status empty, no sendBatch', async () => {
    const NOW = 50 * HOUR;
    const entries = [
      makeEntry('f1', 'b1', NOW - 30 * HOUR, { status: 'failed' }),
      makeEntry('f2', 'b2', NOW - 25 * HOUR, { status: 'failed' }),
    ];
    const h = flushDepsOver(entries, () => NOW);

    await flushOutbox(h.deps);

    expect(h.deletedIds).toHaveLength(1);
    expect(h.deletedIds[0].sort()).toEqual(['f1', 'f2']);
    expect(h.sendCalls).toHaveLength(0);
    expect(h.statusLog).toEqual([{ status: 'empty', remaining: 0 }]);
    expect(entries).toHaveLength(0);
  });

  it('an entry without status counts as pending: not dropped even when older than 25 hours', async () => {
    const NOW = 100 * HOUR;
    const entries = [makeEntry('legacy', 'b1', NOW - 25 * HOUR)];
    const h = flushDepsOver(entries, () => NOW);

    await flushOutbox(h.deps);

    expect(h.deletedIds).toHaveLength(0);
    expect(h.sendCalls).toHaveLength(1);
    expect(entries).toHaveLength(0);
  });
});
