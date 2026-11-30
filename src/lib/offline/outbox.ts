import { openOfflineDb, requestToPromise, transactionDone } from './idb';

const STORE_OUTBOX = 'outbox';

export type OutboxOpKind = 'member.add' | 'member.update' | 'member.remove';

export interface OutboxOp {
  kind: OutboxOpKind;
  memberId: string;
  data?: Record<string, unknown>;
}

export type OutboxEntryStatus = 'pending' | 'failed';

export interface OutboxEntry {
  id: string;
  batchKey: string;
  kind: OutboxOpKind;
  memberId: string;
  data?: Record<string, unknown>;
  createdAt: number;
  // Optional v113 fields (defensive guard, no DB version bump): old entries
  // in idb lack both fields and still read as valid.
  status?: OutboxEntryStatus;
  lastError?: string;
}

// One batch = one user action; batchKey is used for clearBatch once
// the whole batch is synced to the server.
export function beginBatch(): string {
  return crypto.randomUUID();
}

export async function enqueueOp(
  op: OutboxOp,
  batchKey: string,
  createdAt: number = Date.now()
): Promise<OutboxEntry> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  const store = tx.objectStore(STORE_OUTBOX);
  const entry: OutboxEntry = {
    id: crypto.randomUUID(),
    batchKey,
    kind: op.kind,
    memberId: op.memberId,
    data: op.data,
    createdAt,
  };
  store.put(entry);
  await transactionDone(tx);
  return entry;
}

// Set status + lastError on one entry (v113: marker for the flush attempt result).
export async function setEntryStatus(
  id: string,
  status: OutboxEntryStatus,
  lastError?: string
): Promise<void> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  const store = tx.objectStore(STORE_OUTBOX);
  const request = store.get(id);
  const existing = (await requestToPromise(request)) as OutboxEntry | undefined;
  if (existing) {
    const updated: OutboxEntry = { ...existing, status };
    if (lastError !== undefined) {
      updated.lastError = lastError;
    }
    store.put(updated);
  }
  await transactionDone(tx);
}

export async function listOutbox(): Promise<OutboxEntry[]> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_OUTBOX, 'readonly');
  const request = tx.objectStore(STORE_OUTBOX).getAll();
  const entries = (await requestToPromise(request)) as OutboxEntry[];
  await transactionDone(tx);
  return entries.sort((a, b) => a.createdAt - b.createdAt);
}

// Remove entries of a batch that the server has confirmed as successful.
// v113: also used by the retention purge; an entry without a status field counts as pending
// (safe from the purge) because the defensive guard reads status ?? 'pending'.
export function entryStatus(entry: OutboxEntry): OutboxEntryStatus {
  return entry.status ?? 'pending';
}

export async function clearBatch(batchKeys: string[]): Promise<void> {
  if (batchKeys.length === 0) {
    return;
  }
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  const store = tx.objectStore(STORE_OUTBOX);
  const request = store.getAll();
  const entries = (await requestToPromise(request)) as OutboxEntry[];
  for (const entry of entries) {
    if (batchKeys.includes(entry.batchKey)) {
      store.delete(entry.id);
    }
  }
  await transactionDone(tx);
}

// Delete outbox entries by id (v113: used by flushOutbox as deps.deleteEntries
// for the retention purge of expired failed entries and production queue cleanup).
// Ids not found are ignored (safe no-op).
export async function deleteEntriesByIds(ids: string[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  const store = tx.objectStore(STORE_OUTBOX);
  for (const id of ids) {
    store.delete(id);
  }
  await transactionDone(tx);
}

// v113 retention: drop entries with status failed older than maxAgeMs
// (compared against nowMs so tests can inject time). Pending entries, young
// failed entries, and entries without a status counting as pending (defensive guard) stay safe.
// Returns the number of dropped entries.
export async function purgeExpiredOutbox(
  maxAgeMs: number = 24 * 60 * 60 * 1000,
  nowMs: number = Date.now()
): Promise<number> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  const store = tx.objectStore(STORE_OUTBOX);
  const request = store.getAll();
  const entries = (await requestToPromise(request)) as OutboxEntry[];
  let purged = 0;
  for (const entry of entries) {
    const status = entry.status ?? 'pending';
    if (status === 'failed' && nowMs - entry.createdAt > maxAgeMs) {
      store.delete(entry.id);
      purged += 1;
    }
  }
  await transactionDone(tx);
  return purged;
}

export async function countOutbox(): Promise<number> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_OUTBOX, 'readonly');
  const request = tx.objectStore(STORE_OUTBOX).count();
  const count = await requestToPromise(request);
  await transactionDone(tx);
  return count;
}
