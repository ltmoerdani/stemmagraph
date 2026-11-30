// Event payload backfill IO execution: the bridge between the pure
// planBackfillBatch planner and the database via Prisma. This module is the only
// layer allowed to touch IO: candidate queries with cursor pagination,
// per-chunk transactions, and write-conflict retries. No payload or key
// material is ever recorded, only short reason codes of at most 120 characters.
import { planBackfillBatch, type BackfillRow } from './event-backfill-plan';

// Summary of one backfill run: total rows evaluated, how many were
// successfully encrypted, how many were skipped (healthy v2 or no op), the
// error count, and per-row error details as short reason codes without payload.
export type BackfillRunSummary = {
  totalRows: number;
  encrypted: number;
  skipped: number;
  errors: number;
  errorDetails: Array<{ rowId: string; reason: string }>;
};

// Run options: the prisma client is typed loosely so it is easy to mock in
// tests, chunkSize defaults to 200 and is clamped to a maximum of 999, a DEK
// resolver per keyId for planBackfillBatch, a tree-key resolver for legacy rows
// without a keyId, and a progress callback invoked after each chunk completes.
export type BackfillIoOptions = {
  prisma: unknown;
  chunkSize?: number;
  resolveDek: (keyId: string) => Buffer | null;
  resolveTreeKey: (treeId: string) => { dek: Buffer; keyId: string } | null;
  onProgress?: (s: BackfillRunSummary) => void;
};

// Chunk size limits per the spec: default 200, maximum 999.
const DEFAULT_CHUNK_SIZE = 200;
const MAX_CHUNK_SIZE = 999;

// Per-chunk transaction options per the spec.
const TX_OPTIONS = { timeout: 30000, maxWait: 5000 };

// Manual retry for Prisma write conflicts (P2034), at most 3 attempts with the
// same chunk before the chunk is declared failed.
const MAX_TX_RETRIES = 3;

// Prisma write-conflict error code.
const PRISMA_P2034 = 'P2034';

// Normalize chunkSize: default 200 when invalid, clamp to a maximum of 999 and
// a minimum of 1 so pagination does not stall.
function normalisasiChunkSize(chunkSize: number | undefined): number {
  if (
    typeof chunkSize !== 'number' ||
    !Number.isFinite(chunkSize) ||
    chunkSize < 1
  ) {
    return DEFAULT_CHUNK_SIZE;
  }
  return Math.min(Math.floor(chunkSize), MAX_CHUNK_SIZE);
}

// Candidate Event rows from findMany, with explicit select columns.
type EventCandidate = {
  id: string;
  familyTreeId: string | null;
  payloadJson: string;
};

// Candidate LifeEvent rows from findMany, which have their own memberId column.
type LifeEventCandidate = {
  id: string;
  treeId: string | null;
  memberId: string;
  payloadJson: string;
};

// Internal unit of work per row that passed the initial validation.
type RowWork = {
  rowId: string;
  memberId: string;
  keyId: string;
  stored: string;
};

// The prisma delegate used, typed loosely so it is easy to mock.
type AnyDelegate = {
  findMany: (args: unknown) => Promise<unknown[]>;
  update: (args: unknown) => unknown;
};

// Fetch a named delegate from the prisma object, with a clear error when absent.
function ambilDelegate(prisma: unknown, name: string): AnyDelegate {
  const deleg = (prisma as Record<string, unknown>)[name];
  if (deleg === undefined || deleg === null) {
    throw new Error(`Prisma delegate ${name} is not available`);
  }
  return deleg as AnyDelegate;
}

// Result of extracting memberId from the payload: ok carries a valid memberId,
// failure carries the reason legacy_invalid_json or memberId_missing.
type HasilMemberId =
  | { ok: true; memberId: string }
  | { ok: false; reason: 'legacy_invalid_json' | 'memberId_missing' };

// Extract memberId from a JSON string payload. Corrupt JSON becomes
// legacy_invalid_json, valid JSON without a non-empty string memberId becomes
// memberId_missing. Never throws.
function ekstrakMemberId(payloadJson: string): HasilMemberId {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payloadJson) as unknown;
  } catch {
    return { ok: false, reason: 'legacy_invalid_json' };
  }
  if (parsed === null || typeof parsed !== 'object') {
    return { ok: false, reason: 'memberId_missing' };
  }
  const m = (parsed as Record<string, unknown>).memberId;
  if (typeof m !== 'string' || m === '') {
    return { ok: false, reason: 'memberId_missing' };
  }
  return { ok: true, memberId: m };
}

// Determine the keyId from stored: a v1 prefix means the second envelope
// segment, a legacy row with no prefix means the tree's active key via
// resolveTreeKey. Returning null means the row cannot be processed, with
// reason tree_missing.
function tentukanKeyId(
  stored: string,
  treeId: string,
  resolveTreeKey: BackfillIoOptions['resolveTreeKey'],
): string | null {
  if (stored.startsWith('v1:')) {
    return stored.split(':')[1] ?? null;
  }
  const treeKey = resolveTreeKey(treeId);
  if (treeKey === null) return null;
  return treeKey.keyId;
}

// Process one normalized candidate chunk: validate treeId and memberId,
// determine the keyId, then collect units of work. Problematic rows are
// recorded in errorDetails and skipped, and it never throws.
function kumpulkanWorks<T extends { id: string; payloadJson: string }>(
  rows: T[],
  ambilTreeId: (r: T) => string | null,
  ambilMemberId: (r: T) => HasilMemberId,
  resolveTreeKey: BackfillIoOptions['resolveTreeKey'],
  summary: BackfillRunSummary,
  catatError: (rowId: string, reason: string) => void,
): RowWork[] {
  const works: RowWork[] = [];
  for (const r of rows) {
    summary.totalRows += 1;
    // (a) treeId is required; null or empty means tree_missing.
    const treeId = ambilTreeId(r);
    if (treeId === null || treeId === '') {
      catatError(r.id, 'tree_missing');
      continue;
    }
    // (e) a v2 row that slipped through the query is defensively counted as skipped, no op.
    if (r.payloadJson.startsWith('v2:')) {
      summary.skipped += 1;
      continue;
    }
    // (b) memberId must be a non-empty string; corrupt JSON is reported with
    // reason legacy_invalid_json through the extraction result.
    const hasil = ambilMemberId(r);
    if (!hasil.ok) {
      catatError(r.id, hasil.reason);
      continue;
    }
    const memberId = hasil.memberId;
    // (c) keyId from the v1 stored segment, or the tree's active key for legacy rows.
    const keyId = tentukanKeyId(r.payloadJson, treeId, resolveTreeKey);
    if (keyId === null || keyId === '') {
      catatError(r.id, 'tree_missing');
      continue;
    }
    works.push({ rowId: r.id, memberId, keyId, stored: r.payloadJson });
  }
  return works;
}

// Main intent: one backfill run over all Event rows then all LifeEvent rows
// with cursor pagination (orderBy id asc, cursor from the previous chunk's id,
// not skip/offset), plan per chunk via planBackfillBatch, write back through
// ONE $transaction array per chunk with P2034 retry up to 3x, and a combined
// summary for both tables.
export async function runBackfillIo(
  opts: BackfillIoOptions,
): Promise<BackfillRunSummary> {
  const chunkSize = normalisasiChunkSize(opts.chunkSize);
  const prisma = opts.prisma as Record<string, unknown>;
  const eventDelegate = ambilDelegate(prisma, 'event');
  const lifeEventDelegate = ambilDelegate(prisma, 'lifeEvent');
  const tx = prisma.$transaction as (
    arg: unknown,
    options?: unknown,
  ) => Promise<unknown>;

  const summary: BackfillRunSummary = {
    totalRows: 0,
    encrypted: 0,
    skipped: 0,
    errors: 0,
    errorDetails: [],
  };

  // Record one row's error then bump the counter. Reason code only.
  const catatError = (rowId: string, reason: string): void => {
    summary.errorDetails.push({ rowId, reason });
    summary.errors += 1;
  };

  // Execute one chunk of work units: plan the whole chunk at once, assemble the
  // update array per originating table delegate, run ONE transaction with up to
  // 3x P2034 retry. A final failure is recorded per rowId of the chunk and the
  // run continues instead of aborting.
  const eksekusiChunk = async (
    deleg: AnyDelegate,
    works: RowWork[],
  ): Promise<void> => {
    if (works.length === 0) return;

    const rows: BackfillRow[] = works.map((w) => ({
      id: w.rowId,
      memberId: w.memberId,
      keyId: w.keyId,
      stored: w.stored,
    }));

    // One plan call per chunk; results map 1:1 per row.
    const ops = planBackfillBatch(rows, opts.resolveDek);

    const updates: unknown[] = [];
    const rowIdsUpdated: string[] = [];
    for (const op of ops) {
      if (op.kind === 'encrypt') {
        // Delegate update matching the row's originating table, payloadJson column only.
        updates.push(
          deleg.update({
            where: { id: op.rowId },
            data: { payloadJson: op.nextStored },
          }),
        );
        rowIdsUpdated.push(op.rowId);
      } else {
        // Plan error op: dek_missing, legacy_invalid_json, or envelope_corrupt,
        // recorded without stopping the run.
        catatError(op.rowId, op.reason);
      }
    }

    if (updates.length === 0) return;

    // ONE transaction per chunk, manual P2034 retry up to 3 attempts.
    let attempt = 0;
    let committed = false;
    let lastReason = 'tx_failed';
    while (attempt < MAX_TX_RETRIES && !committed) {
      attempt += 1;
      try {
        await tx(updates, TX_OPTIONS);
        committed = true;
      } catch (err) {
        const code = (err as { code?: string } | null)?.code;
        if (code === PRISMA_P2034 && attempt < MAX_TX_RETRIES) {
          // Write conflict: retry the same transaction with the same chunk.
          continue;
        }
        // Final failure: reason at most 120 chars, no payload and no key
        // material, just the error code or a slice of the message.
        const pesan =
          code !== undefined
            ? `tx_error_${code}`
            : ((err as { message?: string } | null)?.message ?? 'tx_failed');
        lastReason = pesan.slice(0, 120);
        break;
      }
    }

    if (committed) {
      summary.encrypted += rowIdsUpdated.length;
      return;
    }
    // Transaction failed: every rowId that had an update in this chunk goes
    // into errorDetails; the run does not fail and continues to the next chunk.
    for (const rowId of rowIdsUpdated) {
      catatError(rowId, lastReason);
    }
  };

  // Process one Event chunk then call onProgress with a copy of the summary.
  const prosesChunkEvent = async (rows: EventCandidate[]): Promise<void> => {
    const works = kumpulkanWorks(
      rows,
      (r) => r.familyTreeId,
      (r) => ekstrakMemberId(r.payloadJson),
      opts.resolveTreeKey,
      summary,
      catatError,
    );
    await eksekusiChunk(eventDelegate, works);
    opts.onProgress?.({ ...summary, errorDetails: [...summary.errorDetails] });
  };

  // Process one LifeEvent chunk: memberId is already its own column.
  const prosesChunkLifeEvent = async (
    rows: LifeEventCandidate[],
  ): Promise<void> => {
    const works = kumpulkanWorks(
      rows,
      (r) => r.treeId,
      (r) => {
        // LifeEvent uses its own memberId column, still validated non-empty.
        const m = r.memberId;
        if (m === null || m === '') {
          return { ok: false, reason: 'memberId_missing' as const };
        }
        return { ok: true, memberId: m };
      },
      opts.resolveTreeKey,
      summary,
      catatError,
    );
    await eksekusiChunk(lifeEventDelegate, works);
    opts.onProgress?.({ ...summary, errorDetails: [...summary.errorDetails] });
  };

  // Phase 1: all Event chunks with id-based cursor pagination.
  let cursor: string | null = null;
  for (;;) {
    const batch = (await eventDelegate.findMany({
      where: { payloadJson: { not: { startsWith: 'v2:' } } },
      select: { id: true, familyTreeId: true, payloadJson: true },
      orderBy: { id: 'asc' },
      cursor: cursor ? { id: cursor } : undefined,
      take: chunkSize,
    })) as EventCandidate[];
    if (batch.length === 0) break;
    await prosesChunkEvent(batch);
    if (batch.length < chunkSize) break;
    cursor = batch[batch.length - 1].id;
  }

  // Phase 2: all LifeEvent chunks with the same pattern; the summary stays a single combined one.
  cursor = null;
  for (;;) {
    const batch = (await lifeEventDelegate.findMany({
      where: { payloadJson: { not: { startsWith: 'v2:' } } },
      select: { id: true, treeId: true, memberId: true, payloadJson: true },
      orderBy: { id: 'asc' },
      cursor: cursor ? { id: cursor } : undefined,
      take: chunkSize,
    })) as LifeEventCandidate[];
    if (batch.length === 0) break;
    await prosesChunkLifeEvent(batch);
    if (batch.length < chunkSize) break;
    cursor = batch[batch.length - 1].id;
  }

  return summary;
}
