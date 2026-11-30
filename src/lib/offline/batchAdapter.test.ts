// v112 slice 3: unit tests for createBatchSender (part B).
// fetch is fully mocked; the familyStore store is lightly mocked to provide
// currentFamilyTreeId. Node environment, no IndexedDB.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const treeIdHolder = { value: 't1' };

vi.mock('../../store/familyStore', () => ({
  useFamilyStore: {
    getState: () => ({ currentFamilyTreeId: treeIdHolder.value }),
  },
}));

import { createBatchSender, BATCH_CONTRACT_ERROR_LABEL } from './batchAdapter';
import { BATCH_OPS_CONTRACT } from './contract';
import type { OutboxEntry } from './outbox';

function makeEntry(overrides: Partial<OutboxEntry> = {}): OutboxEntry {
  return {
    id: 'e1',
    batchKey: 'b1',
    kind: 'member.add',
    memberId: 'm1',
    data: { name: 'Budi' },
    createdAt: 1000,
    ...overrides,
  };
}

// Vitest 4: vi.fn accepts only one type argument (the function type).
const fetchMock = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();

function jsonResponse(status: number): Response {
  return new Response('{}', { status, headers: { 'Content-Type': 'application/json' } });
}

describe('createBatchSender', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    treeIdHolder.value = 't1';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('(1) 200: resolves, URL path, headers, and body match the contract', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200));
    const send = createBatchSender({ fetchImpl: fetchMock as unknown as typeof fetch });
    const entries = [
      makeEntry(),
      makeEntry({ id: 'e2', kind: 'member.remove', memberId: 'm2', data: undefined }),
    ];

    await expect(send(entries, 'b1')).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(BATCH_OPS_CONTRACT.path.replace(':treeId', 't1'));
    expect(init.method).toBe('POST');
    const headers = init.headers as Record<string, string>;
    expect(headers['Idempotency-Key']).toBe('b1');
    expect(headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(String(init.body))).toEqual({
      ops: [
        { kind: 'member.add', memberId: 'm1', data: { name: 'Budi' } },
        { kind: 'member.remove', memberId: 'm2' },
      ],
    });
  });

  it('(2) 400: throws with the contract label, no retry (exactly one fetch call)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400));
    const send = createBatchSender({ fetchImpl: fetchMock as unknown as typeof fetch });

    await expect(send([makeEntry()], 'b1')).rejects.toThrow(BATCH_CONTRACT_ERROR_LABEL);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('(3) 422: throws with the contract label', async () => {
    fetchMock.mockResolvedValue(jsonResponse(422));
    const send = createBatchSender({ fetchImpl: fetchMock as unknown as typeof fetch });

    await expect(send([makeEntry()], 'b1')).rejects.toThrow(BATCH_CONTRACT_ERROR_LABEL);
  });

  it('(4) 409: throws with the contract label', async () => {
    fetchMock.mockResolvedValue(jsonResponse(409));
    const send = createBatchSender({ fetchImpl: fetchMock as unknown as typeof fetch });

    await expect(send([makeEntry()], 'b1')).rejects.toThrow(BATCH_CONTRACT_ERROR_LABEL);
  });

  it('(5) fetch rejects (network): throws without the contract label, the caller may retry', async () => {
    fetchMock.mockRejectedValue(new TypeError('network down'));
    const send = createBatchSender({ fetchImpl: fetchMock as unknown as typeof fetch });

    await expect(send([makeEntry()], 'b1')).rejects.toThrow(/network failure/);
    await expect(send([makeEntry()], 'b1')).rejects.not.toThrow(BATCH_CONTRACT_ERROR_LABEL);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  // v113 QA fix: server answers are named ContractError so isContractError
  // in flushOutbox recognizes them as final answers (not retried as transport).
  it('(6) 400: the error has name ContractError', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400));
    const send = createBatchSender({ fetchImpl: fetchMock as unknown as typeof fetch });

    let caught: Error | undefined;
    try {
      await send([makeEntry()], 'b1');
    } catch (error) {
      caught = error as Error;
    }
    expect(caught).toBeInstanceOf(Error);
    expect(caught?.name).toBe('ContractError');
    expect(caught?.message).toContain(BATCH_CONTRACT_ERROR_LABEL);
  });

  it('(7) 500: the error also has name ContractError (final answer, not retried)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500));
    const send = createBatchSender({ fetchImpl: fetchMock as unknown as typeof fetch });

    let caught: Error | undefined;
    try {
      await send([makeEntry()], 'b1');
    } catch (error) {
      caught = error as Error;
    }
    expect(caught).toBeInstanceOf(Error);
    expect(caught?.name).toBe('ContractError');
    expect(caught?.message).toContain('status 500');
  });

  it('(8) network failure: the error does NOT have name ContractError', async () => {
    fetchMock.mockRejectedValue(new TypeError('network down'));
    const send = createBatchSender({ fetchImpl: fetchMock as unknown as typeof fetch });

    let caught: Error | undefined;
    try {
      await send([makeEntry()], 'b1');
    } catch (error) {
      caught = error as Error;
    }
    expect(caught).toBeInstanceOf(Error);
    expect(caught?.name).not.toBe('ContractError');
  });
});
