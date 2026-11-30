// Test runBackfillIo with a mock prisma and no real DB: event.findMany and
// lifeEvent.findMany are made to return synthetic rows, $transaction takes the
// update array then succeeds or rejects per scenario. The v1 envelope is built
// for real via encryptEventPayload so the real planBackfillBatch can decrypt it
// and upgrade it to v2.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runBackfillIo } from './event-backfill-io';
import { encryptEventPayload } from './event-payload-cipher';

// Synthetic 32-byte DEK for resolveDek and resolveTreeKey.
const dek = Buffer.alloc(32, 7);

// A valid legacy JSON payload, ready to be re-encrypted to v2.
const legacy = (memberId: string): string => JSON.stringify({ memberId });

// A real v1 envelope: JSON plaintext containing memberId, encrypted with the
// same dek and keyId the test resolvers hand back.
const v1Nyata = (keyId: string, memberId: string): string =>
  encryptEventPayload(dek, keyId, { memberId });

// Mock prisma state: per-delegate findMany reply queues and transaction
// behavior that each test can configure.
type MockState = {
  eventRows: unknown[][];
  lifeEventRows: unknown[][];
  txImpl?: (updates: unknown[], options: unknown) => Promise<unknown>;
};

function buatPrisma(state: MockState): unknown {
  const buatDelegate = (antrian: unknown[][], tag: string) => ({
    findMany: vi.fn(async () => {
      const next = antrian.shift();
      return next ?? [];
    }),
    update: vi.fn((args: unknown) => ({ tag, args })),
  });
  const eventDelegate = buatDelegate(state.eventRows, 'event');
  const lifeEventDelegate = buatDelegate(state.lifeEventRows, 'lifeEvent');
  return {
    event: eventDelegate,
    lifeEvent: lifeEventDelegate,
    $transaction: vi.fn(async (updates: unknown[], options: unknown) => {
      if (state.txImpl) return state.txImpl(updates, options);
      return null;
    }),
  };
}

// Default resolver: keyIds formatted k<n> are available, others are null.
const resolveDek = (keyId: string): Buffer | null =>
  /^k\d+$/.test(keyId) ? dek : null;
const resolveTreeKey = (): { dek: Buffer; keyId: string } | null => ({
  dek,
  keyId: 'k1',
});

// Helper to get a delegate from the mock prisma for call inspection.
function deleg(
  prisma: unknown,
  name: string,
): { update: ReturnType<typeof vi.fn> } {
  return (prisma as Record<string, unknown>)[name] as never;
}

// Helper to get the $transaction mock for call counting.
function txMock(prisma: unknown): ReturnType<typeof vi.fn> {
  return (prisma as Record<string, unknown>).$transaction as ReturnType<
    typeof vi.fn
  >;
}

describe('runBackfillIo', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('case 1: mix of 3 v1 + 2 legacy + 1 v2, encrypted 5 and skipped 1', async () => {
    // Three v1 rows live in LifeEvent which has its own memberId column, two
    // legacy and one v2 in Event where memberId is extracted from the JSON.
    const lifeEventRows = [
      {
        id: 'l1',
        treeId: 't1',
        memberId: 'm1',
        payloadJson: v1Nyata('k1', 'm1'),
      },
      {
        id: 'l2',
        treeId: 't1',
        memberId: 'm2',
        payloadJson: v1Nyata('k1', 'm2'),
      },
      {
        id: 'l3',
        treeId: 't1',
        memberId: 'm3',
        payloadJson: v1Nyata('k1', 'm3'),
      },
    ];
    const eventRows = [
      { id: 'e4', familyTreeId: 't1', payloadJson: legacy('m4') },
      { id: 'e5', familyTreeId: 't1', payloadJson: legacy('m5') },
      { id: 'e6', familyTreeId: 't1', payloadJson: 'v2:k1:aa:bb:cc' },
    ];
    const state: MockState = {
      eventRows: [eventRows],
      lifeEventRows: [lifeEventRows],
    };
    const prisma = buatPrisma(state);
    const summary = await runBackfillIo({
      prisma,
      resolveDek,
      resolveTreeKey,
    });
    expect(summary.totalRows).toBe(6);
    expect(summary.encrypted).toBe(5);
    expect(summary.skipped).toBe(1);
    expect(summary.errors).toBe(0);
    expect(summary.errorDetails).toEqual([]);
    // Updates sent via $transaction: one transaction per chunk table.
    expect(txMock(prisma)).toHaveBeenCalledTimes(2);
    const txEvent = txMock(prisma).mock.calls[0][0] as unknown[];
    const txLife = txMock(prisma).mock.calls[1][0] as unknown[];
    expect(txEvent).toHaveLength(2);
    expect(txLife).toHaveLength(3);
    expect(deleg(prisma, 'event').update).toHaveBeenCalledTimes(2);
    expect(deleg(prisma, 'lifeEvent').update).toHaveBeenCalledTimes(3);
  });

  it('case 2: a null dek yields dek_missing without throwing', async () => {
    const state: MockState = {
      eventRows: [
        [{ id: 'e1', familyTreeId: 't1', payloadJson: legacy('m1') }],
      ],
      lifeEventRows: [[]],
    };
    const prisma = buatPrisma(state);
    const summary = await runBackfillIo({
      prisma,
      resolveDek: () => null,
      resolveTreeKey,
    });
    expect(summary.errors).toBe(1);
    expect(summary.errorDetails).toEqual([
      { rowId: 'e1', reason: 'dek_missing' },
    ]);
  });

  it('case 3: corrupt legacy JSON becomes legacy_invalid_json without throwing', async () => {
    const state: MockState = {
      eventRows: [
        [{ id: 'e1', familyTreeId: 't1', payloadJson: '{bukan json' }],
      ],
      lifeEventRows: [[]],
    };
    const prisma = buatPrisma(state);
    const summary = await runBackfillIo({
      prisma,
      resolveDek,
      resolveTreeKey,
    });
    expect(summary.errorDetails).toEqual([
      { rowId: 'e1', reason: 'legacy_invalid_json' },
    ]);
  });

  it('case 4: a corrupt v1 envelope becomes envelope_corrupt without throwing', async () => {
    // An envelope with the right keyId but an invalid cipher segment, so the
    // real planBackfillBatch fails to decrypt it and flags envelope_corrupt.
    const state: MockState = {
      lifeEventRows: [
        [
          {
            id: 'l1',
            treeId: 't1',
            memberId: 'm1',
            payloadJson: 'v1:k1:IVYANGSALAH:TAGSALAH:CIPHERSALAH',
          },
        ],
      ],
      eventRows: [[]],
    };
    const prisma = buatPrisma(state);
    const summary = await runBackfillIo({
      prisma,
      resolveDek,
      resolveTreeKey,
    });
    expect(summary.errorDetails).toEqual([
      { rowId: 'l1', reason: 'envelope_corrupt' },
    ]);
  });

  it('case 5: $transaction rejects P2034, that chunk errors, the other chunk succeeds', async () => {
    const eventRows = [
      { id: 'e1', familyTreeId: 't1', payloadJson: legacy('m1') },
      { id: 'e2', familyTreeId: 't1', payloadJson: legacy('m2') },
    ];
    const state: MockState = {
      eventRows: [eventRows],
      lifeEventRows: [
        [
          {
            id: 'l1',
            treeId: 't1',
            memberId: 'm3',
            payloadJson: legacy('m3'),
          },
        ],
      ],
      // Only the Event chunk transaction always conflicts; the LifeEvent chunk
      // succeeds so you can see the run continue when one chunk fails.
      txImpl: async (updates) => {
        const first = (updates as Array<{ tag?: string }>)[0];
        if (first && first.tag === 'event') {
          throw Object.assign(new Error('conflict'), { code: 'P2034' });
        }
        return null;
      },
    };
    const prisma = buatPrisma(state);
    const summary = await runBackfillIo({
      prisma,
      chunkSize: 200,
      resolveDek,
      resolveTreeKey,
    });
    // The Event chunk fails after 3 retries, its two rowIds go into
    // errorDetails; the LifeEvent chunk still succeeds so encrypted is 1.
    expect(summary.encrypted).toBe(1);
    expect(summary.errors).toBe(2);
    expect(summary.errorDetails).toEqual([
      { rowId: 'e1', reason: 'tx_error_P2034' },
      { rowId: 'e2', reason: 'tx_error_P2034' },
    ]);
    // Event chunk retried 3x, LifeEvent chunk 1x, 4 calls in total.
    expect(txMock(prisma)).toHaveBeenCalledTimes(4);
  });

  it('case 6: idempotent re-run, all rows v2, encrypted 0', async () => {
    const state: MockState = {
      eventRows: [
        [
          { id: 'e1', familyTreeId: 't1', payloadJson: 'v2:k1:aa:bb:cc' },
          { id: 'e2', familyTreeId: 't1', payloadJson: 'v2:k1:aa:bb:cc' },
        ],
      ],
      lifeEventRows: [[]],
    };
    const prisma = buatPrisma(state);
    const summary = await runBackfillIo({
      prisma,
      resolveDek,
      resolveTreeKey,
    });
    expect(summary.encrypted).toBe(0);
    expect(summary.skipped).toBe(2);
    expect(summary.errors).toBe(0);
    // No rows to process means no transaction at all.
    expect(txMock(prisma)).not.toHaveBeenCalled();
  });

  it('case 7: onProgress is called after each chunk completes', async () => {
    // Two Event chunks with chunkSize 2: 4 legacy rows in total.
    const eventRows = [
      { id: 'e1', familyTreeId: 't1', payloadJson: legacy('m1') },
      { id: 'e2', familyTreeId: 't1', payloadJson: legacy('m2') },
      { id: 'e3', familyTreeId: 't1', payloadJson: legacy('m3') },
      { id: 'e4', familyTreeId: 't1', payloadJson: legacy('m4') },
    ];
    const state: MockState = {
      eventRows: [eventRows.slice(0, 2), eventRows.slice(2)],
      lifeEventRows: [[]],
    };
    const prisma = buatPrisma(state);
    const onProgress = vi.fn();
    const summary = await runBackfillIo({
      prisma,
      chunkSize: 2,
      resolveDek,
      resolveTreeKey,
      onProgress,
    });
    // Called once per chunk that holds rows, with a copy of the running summary.
    expect(onProgress).toHaveBeenCalledTimes(2);
    const pertama = onProgress.mock.calls[0][0];
    const kedua = onProgress.mock.calls[1][0];
    expect(pertama.totalRows).toBe(2);
    expect(pertama.encrypted).toBe(2);
    expect(kedua.totalRows).toBe(4);
    expect(kedua.encrypted).toBe(4);
    expect(summary.encrypted).toBe(4);
    // The copy does not change as the main summary advances.
    expect(pertama.totalRows).toBe(2);
  });

  it('case 8: an Event with no memberId in the payload becomes memberId_missing', async () => {
    const state: MockState = {
      eventRows: [
        [
          {
            id: 'e1',
            familyTreeId: 't1',
            payloadJson: JSON.stringify({ lain: 'nilai' }),
          },
        ],
      ],
      lifeEventRows: [[]],
    };
    const prisma = buatPrisma(state);
    const summary = await runBackfillIo({
      prisma,
      resolveDek,
      resolveTreeKey,
    });
    expect(summary.errorDetails).toEqual([
      { rowId: 'e1', reason: 'memberId_missing' },
    ]);
    expect(summary.errors).toBe(1);
  });

  it('case 9: a null treeId becomes tree_missing for both tables', async () => {
    const state: MockState = {
      eventRows: [
        [{ id: 'e1', familyTreeId: null, payloadJson: legacy('m1') }],
      ],
      lifeEventRows: [
        [
          {
            id: 'l1',
            treeId: null,
            memberId: 'm1',
            payloadJson: legacy('m1'),
          },
        ],
      ],
    };
    const prisma = buatPrisma(state);
    const summary = await runBackfillIo({
      prisma,
      resolveDek,
      resolveTreeKey,
    });
    expect(summary.errorDetails).toEqual([
      { rowId: 'e1', reason: 'tree_missing' },
      { rowId: 'l1', reason: 'tree_missing' },
    ]);
    expect(summary.errors).toBe(2);
  });
});
