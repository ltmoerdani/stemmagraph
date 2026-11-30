import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  beginBatch,
  clearBatch,
  countOutbox,
  deleteEntriesByIds,
  enqueueOp,
  listOutbox,
  purgeExpiredOutbox,
  setEntryStatus,
} from './outbox';
import { closeOfflineDb, openOfflineDb } from './idb';

class MockRequest<T> {
  result: T;
  error: DOMException | null = null;
  onsuccess: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(result: T) {
    this.result = result;
  }
}

class MockObjectStore {
  private entries = new Map<string, unknown>();
  indexNames: DOMStringList;

  constructor() {
    this.indexNames = {
      length: 1,
      item: () => 'batchKey',
      contains: (name: string) => name === 'batchKey',
    } as unknown as DOMStringList;
  }

  get(key: IDBValidKey): MockRequest<unknown> {
    const value = this.entries.get(String(key));
    return this.settle(new MockRequest(value === undefined ? undefined : value));
  }

  put(record: { id: string }): MockRequest<IDBValidKey> {
    this.entries.set(record.id, record);
    return this.settle(new MockRequest(record.id));
  }

  delete(key: IDBValidKey): MockRequest<undefined> {
    this.entries.delete(String(key));
    return this.settle(new MockRequest(undefined));
  }

  clear(): MockRequest<undefined> {
    this.entries.clear();
    return this.settle(new MockRequest(undefined));
  }

  getAll(): MockRequest<unknown[]> {
    return this.settle(new MockRequest(Array.from(this.entries.values())));
  }

  count(): MockRequest<number> {
    return this.settle(new MockRequest(this.entries.size));
  }

  createIndex(): void {
    // the index is already represented by the static indexNames above
  }

  private settle<T>(request: MockRequest<T>): MockRequest<T> {
    queueMicrotask(() => {
      request.onsuccess?.();
    });
    return request;
  }
}

class MockTransaction {
  oncomplete: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  objectStore(): MockObjectStore {
    return this.store;
  }

  constructor(private store: MockObjectStore) {
    // Macrotask, same reason as idb.test.ts: the oncomplete handler must be
    // attached before the callback runs.
    setTimeout(() => {
      this.oncomplete?.();
    }, 0);
  }
}

interface MockDbShape {
  stores: Map<string, MockObjectStore>;
}

function makeStoreList(names: string[]): DOMStringList {
  return {
    length: names.length,
    item: (index: number) => names[index],
    contains: (name: string) => names.includes(name),
    [Symbol.iterator]: function* () {
      yield* names;
    },
  } as unknown as DOMStringList;
}

class MockIndexedDb {
  objectStoreNames: DOMStringList;
  private shape: MockDbShape;

  constructor(storeNames: string[]) {
    this.objectStoreNames = makeStoreList(storeNames);
    this.shape = { stores: new Map() };
    for (const name of storeNames) {
      this.shape.stores.set(name, new MockObjectStore());
    }
  }

  transaction(storeNames: string | string[]): MockTransaction {
    const name = Array.isArray(storeNames) ? storeNames[0] : storeNames;
    const store = this.shape.stores.get(name) ?? new MockObjectStore();
    return new MockTransaction(store);
  }

  createObjectStore(name: string): MockObjectStore {
    const store = new MockObjectStore();
    this.shape.stores.set(name, store);
    const names = Array.from(this.shape.stores.keys());
    this.objectStoreNames = makeStoreList(names);
    return store;
  }

  close(): void {
    // no-op in mock
  }
}

class MockOpenRequest extends MockRequest<MockIndexedDb> {
  onupgradeneeded: (() => void) | null = null;

  constructor(storeNames: string[]) {
    super(new MockIndexedDb(storeNames));
    queueMicrotask(() => {
      this.onupgradeneeded?.();
      this.onsuccess?.();
    });
  }
}

function installMockIndexedDb(storeNames: string[]): void {
  const factory = {
    open: () => new MockOpenRequest(storeNames),
  };
  vi.stubGlobal('indexedDB', factory);
}

describe('offline outbox wrapper', () => {
  beforeEach(() => {
    installMockIndexedDb(['trees', 'tree-backup', 'outbox']);
  });

  afterEach(() => {
    closeOfflineDb();
    vi.unstubAllGlobals();
  });

  it('(a) enqueueOp stores the entry with id, batchKey, createdAt filled', async () => {
    const batchKey = beginBatch();
    const entry = await enqueueOp(
      { kind: 'member.add', memberId: 'm1', data: { name: 'Ali' } },
      batchKey
    );
    expect(entry.id).toBeTypeOf('string');
    expect(entry.id).not.toBe('');
    expect(entry.batchKey).toBe(batchKey);
    expect(entry.kind).toBe('member.add');
    expect(entry.memberId).toBe('m1');
    expect(entry.data).toEqual({ name: 'Ali' });
    expect(entry.createdAt).toBeTypeOf('number');
  });

  it('(b) listOutbox is ordered by ascending createdAt', async () => {
    const batchKey = beginBatch();
    await enqueueOp({ kind: 'member.add', memberId: 'm1' }, batchKey);
    await enqueueOp({ kind: 'member.update', memberId: 'm2' }, batchKey);
    await enqueueOp({ kind: 'member.remove', memberId: 'm3' }, batchKey);
    const list = await listOutbox();
    expect(list.map((e) => e.memberId)).toEqual(['m1', 'm2', 'm3']);
    for (let i = 1; i < list.length; i += 1) {
      expect(list[i - 1].createdAt).toBeLessThanOrEqual(list[i].createdAt);
    }
  });

  it('(c) clearBatch deletes only the requested batch', async () => {
    const batchA = beginBatch();
    const batchB = beginBatch();
    await enqueueOp({ kind: 'member.add', memberId: 'm1' }, batchA);
    await enqueueOp({ kind: 'member.add', memberId: 'm2' }, batchB);
    await enqueueOp({ kind: 'member.update', memberId: 'm3' }, batchA);
    await clearBatch([batchA]);
    const remaining = await listOutbox();
    expect(remaining.length).toBe(1);
    expect(remaining[0].memberId).toBe('m2');
    expect(remaining[0].batchKey).toBe(batchB);
  });

  it('(d) countOutbox is correct', async () => {
    expect(await countOutbox()).toBe(0);
    const batchKey = beginBatch();
    await enqueueOp({ kind: 'member.add', memberId: 'm1' }, batchKey);
    await enqueueOp({ kind: 'member.remove', memberId: 'm2' }, batchKey);
    expect(await countOutbox()).toBe(2);
    await clearBatch([batchKey]);
    expect(await countOutbox()).toBe(0);
  });

  it('(e) a DB version upgrade does not delete old stores', async () => {
    // Start from an old DB version that only has trees (v1).
    // The mock runs onupgradeneeded on open, so tree-backup and
    // outbox are created by the upgrade; what is asserted is that trees stay intact.
    installMockIndexedDb(['trees']);
    const dbUpgraded = await openOfflineDb();
    expect(dbUpgraded.objectStoreNames.contains('trees')).toBe(true);
    expect(dbUpgraded.objectStoreNames.contains('tree-backup')).toBe(true);
    expect(dbUpgraded.objectStoreNames.contains('outbox')).toBe(true);
    closeOfflineDb();

    // Reopen with the full tree stores: all stores remain readable.
    installMockIndexedDb(['trees', 'tree-backup', 'outbox']);
    const dbFull = await openOfflineDb();
    expect(dbFull.objectStoreNames.contains('trees')).toBe(true);
    expect(dbFull.objectStoreNames.contains('tree-backup')).toBe(true);
    expect(dbFull.objectStoreNames.contains('outbox')).toBe(true);
  });
});

describe('outbox v113: createdAt inject, setEntryStatus, purgeExpiredOutbox', () => {
  beforeEach(() => {
    installMockIndexedDb(['trees', 'tree-backup', 'outbox']);
  });

  afterEach(() => {
    closeOfflineDb();
    vi.unstubAllGlobals();
  });

  it('enqueueOp accepts an injected createdAt, and stays backward compatible without the third argument', async () => {
    const batchKey = beginBatch();
    const injected = 1_000_000;
    const entry = await enqueueOp({ kind: 'member.add', memberId: 'm1' }, batchKey, injected);
    expect(entry.createdAt).toBe(injected);

    const batchKey2 = beginBatch();
    const entryDefault = await enqueueOp({ kind: 'member.add', memberId: 'm2' }, batchKey2);
    expect(entryDefault.createdAt).toBeTypeOf('number');
    expect(Math.abs(entryDefault.createdAt - Date.now())).toBeLessThan(1000);
  });

  it('setEntryStatus writes status failed plus lastError, then back to pending', async () => {
    const batchKey = beginBatch();
    const entry = await enqueueOp({ kind: 'member.add', memberId: 'm1' }, batchKey);

    await setEntryStatus(entry.id, 'failed', 'failed 5x transport: b1');
    const list = await listOutbox();
    expect(list).toHaveLength(1);
    expect(list[0].status).toBe('failed');
    expect(list[0].lastError).toBe('failed 5x transport: b1');

    await setEntryStatus(entry.id, 'pending');
    const list2 = await listOutbox();
    expect(list2[0].status).toBe('pending');
  });

  it('purgeExpiredOutbox: failed 25 hours is dropped, failed 23 hours and pending 25 hours are safe', async () => {
    const NOW = 100 * 60 * 60 * 1000;
    const HOUR = 60 * 60 * 1000;
    const oldFailed = await enqueueOp(
      { kind: 'member.add', memberId: 'm1' },
      beginBatch(),
      NOW - 25 * HOUR
    );
    await setEntryStatus(oldFailed.id, 'failed', 'stuck');
    const youngFailed = await enqueueOp(
      { kind: 'member.add', memberId: 'm2' },
      beginBatch(),
      NOW - 23 * HOUR
    );
    await setEntryStatus(youngFailed.id, 'failed', 'recent');
    await enqueueOp({ kind: 'member.add', memberId: 'm3' }, beginBatch(), NOW - 25 * HOUR);

    const purged = await purgeExpiredOutbox(24 * HOUR, NOW);
    expect(purged).toBe(1);

    const remaining = await listOutbox();
    expect(remaining.map((e) => e.memberId).sort()).toEqual(['m2', 'm3']);
  });

  it('purgeExpiredOutbox: an entry without status older than 25 hours counts as pending and is safe', async () => {
    const NOW = 100 * 60 * 60 * 1000;
    const HOUR = 60 * 60 * 1000;
    await enqueueOp({ kind: 'member.add', memberId: 'legacy' }, beginBatch(), NOW - 25 * HOUR);

    const purged = await purgeExpiredOutbox(24 * HOUR, NOW);
    expect(purged).toBe(0);
    expect(await countOutbox()).toBe(1);
  });

  it('deleteEntriesByIds: deletes 2 ids out of 3, the rest stay intact', async () => {
    const e1 = await enqueueOp({ kind: 'member.add', memberId: 'm1' }, beginBatch());
    const e2 = await enqueueOp({ kind: 'member.add', memberId: 'm2' }, beginBatch());
    const e3 = await enqueueOp({ kind: 'member.add', memberId: 'm3' }, beginBatch());

    await deleteEntriesByIds([e1.id, e3.id]);

    const remaining = await listOutbox();
    expect(remaining.map((e) => e.id)).toEqual([e2.id]);
    expect(remaining[0].memberId).toBe('m2');
  });

  it('deleteEntriesByIds: an id absent from the store is a safe no-op', async () => {
    const entry = await enqueueOp({ kind: 'member.add', memberId: 'm1' }, beginBatch());

    await expect(deleteEntriesByIds(['id-palsu-1', 'id-palsu-2'])).resolves.toBeUndefined();

    const remaining = await listOutbox();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(entry.id);
  });
});
