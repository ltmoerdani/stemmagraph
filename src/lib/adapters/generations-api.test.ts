import { describe, it, expect, vi, afterEach } from 'vitest';
import { RestAdapter } from './rest.adapter';
import { AdapterError, type GenerationsCountDto } from './types';

/**
 * v285: pin the adapter generation stats surface. Test focus: the
 * getGenerationsCount contract on RestAdapter, the exact URL path with the
 * treeId encoded, the generationCount payload passed through as-is
 * including extra fields without sanitization, and network errors plus
 * non-OK 401, 403, 404 responses propagating to the caller with no local catch.
 */

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const makeRest = () => new RestAdapter({ baseUrl: 'http://stub.test' });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('RestAdapter getGenerationsCount', () => {
  it('returns the generationCount payload as-is on 200', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { generationCount: 4 }));
    vi.stubGlobal('fetch', fetchMock);

    const hasil = await makeRest().getGenerationsCount('tree_1');

    expect(hasil).toEqual({ generationCount: 4 });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://stub.test/trees/tree_1/stats/generations');
    expect(init.method).toBe('GET');
  });

  it('URL path is exactly /trees/<id>/stats/generations with no query', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { generationCount: 1 }));
    vi.stubGlobal('fetch', fetchMock);

    await makeRest().getGenerationsCount('tree_abc');

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://stub.test/trees/tree_abc/stats/generations');
    expect(String(url)).not.toContain('?');
  });

  it('a treeId with special characters stays encoded in the path', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { generationCount: 2 }));
    vi.stubGlobal('fetch', fetchMock);

    await makeRest().getGenerationsCount('tr ee/1?x');

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://stub.test/trees/tr%20ee%2F1%3Fx/stats/generations');
  });

  it('network error propagates to the caller with no catch', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

    await expect(makeRest().getGenerationsCount('tree_1')).rejects.toThrow(TypeError);
  });

  it('a 401 response surfaces as an AdapterError with statusCode 401', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(401, { message: 'tidak berwenang' })));

    const err = await makeRest().getGenerationsCount('tree_1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AdapterError);
    expect((err as AdapterError).statusCode).toBe(401);
  });

  it('a 403 response surfaces as an AdapterError with statusCode 403', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(403, { message: 'terlarang' })));

    const err = await makeRest().getGenerationsCount('tree_1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AdapterError);
    expect((err as AdapterError).statusCode).toBe(403);
  });

  it('a 404 response surfaces as an AdapterError with statusCode 404', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(404, { message: 'pohon nihil' })));

    const err = await makeRest().getGenerationsCount('tree_1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AdapterError);
    expect((err as AdapterError).statusCode).toBe(404);
  });

  it('a payload with extra fields is passed through as-is without sanitization', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json(200, { generationCount: 7, depthByMember: { mem_1: 1 }, cached: true }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const hasil: GenerationsCountDto = await makeRest().getGenerationsCount('tree_9');

    expect(hasil.generationCount).toBe(7);
    // The DTO deliberately does not declare extra fields; widening goes
    // through `unknown` (not straight to Record) because an interface with
    // no index signature is not structurally compatible. Runtime assertions
    // stay intact.
    const extra = hasil as unknown as Record<string, unknown>;
    expect(extra['depthByMember']).toEqual({ mem_1: 1 });
    expect(extra['cached']).toBe(true);
  });
});
