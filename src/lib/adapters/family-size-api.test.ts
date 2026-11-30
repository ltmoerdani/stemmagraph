import { describe, it, expect, vi, afterEach } from 'vitest';
import { RestAdapter } from './rest.adapter';
import { AdapterError, type FamilySizeStatsDto } from './types';

/**
 * v289: pin the adapter family-size stats surface. Test focus: the
 * getFamilySizeStats contract on RestAdapter, the exact URL path with the
 * treeId encoded, the aggregate payload passed through as-is including null
 * average and median plus extra fields without sanitization, and network
 * errors plus non-OK 401, 403, 404 responses propagating to the caller with
 * no local catch.
 */

const payloadLengkap = {
  average: 2.5,
  median: 2,
  max: 6,
  distribution: { zero: 1, oneToTwo: 3, threeToFour: 2, fivePlus: 1 },
  familyCount: 7,
  excludedCount: 1,
};

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const makeRest = () => new RestAdapter({ baseUrl: 'http://stub.test' });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('RestAdapter getFamilySizeStats', () => {
  it('returns the full aggregate payload as-is on 200', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, payloadLengkap));
    vi.stubGlobal('fetch', fetchMock);

    const hasil = await makeRest().getFamilySizeStats('tree_1');

    expect(hasil).toEqual(payloadLengkap);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://stub.test/trees/tree_1/stats/family-size');
    expect(init.method).toBe('GET');
  });

  it('URL path is exactly /trees/<id>/stats/family-size with no query', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, payloadLengkap));
    vi.stubGlobal('fetch', fetchMock);

    await makeRest().getFamilySizeStats('tree_abc');

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://stub.test/trees/tree_abc/stats/family-size');
    expect(String(url)).not.toContain('?');
  });

  it('a treeId with special characters stays encoded in the path', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, payloadLengkap));
    vi.stubGlobal('fetch', fetchMock);

    await makeRest().getFamilySizeStats('tr ee/1?x');

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://stub.test/trees/tr%20ee%2F1%3Fx/stats/family-size');
  });

  it('network error propagates to the caller with no catch', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

    await expect(makeRest().getFamilySizeStats('tree_1')).rejects.toThrow(TypeError);
  });

  it('a 401 response surfaces as an AdapterError with statusCode 401', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(401, { message: 'tidak berwenang' })));

    const err = await makeRest().getFamilySizeStats('tree_1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AdapterError);
    expect((err as AdapterError).statusCode).toBe(401);
  });

  it('a 403 response surfaces as an AdapterError with statusCode 403', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(403, { message: 'terlarang' })));

    const err = await makeRest().getFamilySizeStats('tree_1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AdapterError);
    expect((err as AdapterError).statusCode).toBe(403);
  });

  it('a 404 response surfaces as an AdapterError with statusCode 404', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(404, { message: 'pohon nihil' })));

    const err = await makeRest().getFamilySizeStats('tree_1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AdapterError);
    expect((err as AdapterError).statusCode).toBe(404);
  });

  it('null average and median are passed through intact, not turned into numbers', async () => {
    const payloadNull = {
      average: null,
      median: null,
      max: 0,
      distribution: { zero: 0, oneToTwo: 0, threeToFour: 0, fivePlus: 0 },
      familyCount: 0,
      excludedCount: 0,
    };
    const fetchMock = vi.fn().mockResolvedValue(json(200, payloadNull));
    vi.stubGlobal('fetch', fetchMock);

    const hasil: FamilySizeStatsDto = await makeRest().getFamilySizeStats('tree_kosong');

    expect(hasil.average).toBeNull();
    expect(hasil.median).toBeNull();
    expect(hasil).toEqual(payloadNull);
  });

  it('a payload with extra fields is passed through as-is without sanitization', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json(200, { ...payloadLengkap, cached: true, generatedAt: '2026-10-18T00:00:00Z' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const hasil: FamilySizeStatsDto = await makeRest().getFamilySizeStats('tree_9');

    expect(hasil.familyCount).toBe(7);
    // The DTO deliberately does not declare extra fields; widening goes
    // through `unknown` (not straight to Record) because an interface with
    // no index signature is not structurally compatible. Runtime assertions
    // stay intact.
    const extra = hasil as unknown as Record<string, unknown>;
    expect(extra['cached']).toBe(true);
    expect(extra['generatedAt']).toBe('2026-10-18T00:00:00Z');
  });
});
