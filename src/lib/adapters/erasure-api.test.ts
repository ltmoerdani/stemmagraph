import { describe, it, expect, vi, afterEach } from 'vitest';
import { getErasureApi, setAdapter, resetAdapter } from './index';
import { RestAdapter } from './rest.adapter';
import { MockAdapter } from './mock.adapter';
import { AdapterError } from './types';

/**
 * v420 AC5: pin the REST adapter's self-service data erasure surface. Test
 * focus: the factory contract of getErasureApi (null for non-server
 * adapters, an instance for RestAdapter), routing of the three methods to
 * /members/:id/erasure with the correct HTTP methods, server status
 * normalization (REQUESTED to pending, COMPLETED to completed, anything
 * else to none), 404 on GET translated into a none view instead of a
 * throw, and statusCode passed through from the write response body.
 */

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const makeRest = () => new RestAdapter({ baseUrl: 'http://stub.test' });

afterEach(() => {
  vi.unstubAllGlobals();
  resetAdapter();
});

describe('getErasureApi (factory)', () => {
  it('null for a mock adapter without a server backend', () => {
    setAdapter(new MockAdapter());
    expect(getErasureApi()).toBeNull();
  });

  it('not null for RestAdapter and returns the active instance', () => {
    const rest = makeRest();
    setAdapter(rest);
    const api = getErasureApi();
    expect(api).not.toBeNull();
    expect(api).toBe(rest);
  });
});

describe('RestAdapter erasure surface', () => {
  it('getErasure calls GET /members/:id/erasure and maps REQUESTED to pending', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json(200, {
        status: 200,
        request: { memberId: 'm-1', status: 'REQUESTED', requestedAt: '2026-10-01T00:00:00.000Z', dueAt: '2026-10-31T00:00:00.000Z' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const view = await makeRest().getErasure('m-1');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://stub.test/members/m-1/erasure');
    expect(init.method).toBe('GET');
    expect(view).toEqual({
      status: 'pending',
      requestedAt: '2026-10-01T00:00:00.000Z',
      completedAt: null,
    });
  });

  it('getErasure translates 404 into a none view without throwing', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(404, { code: 'ERASURE_NOT_FOUND', message: 'erasure request not found' }));
    vi.stubGlobal('fetch', fetchMock);

    const view = await makeRest().getErasure('m-1');

    expect(view).toEqual({ status: 'none', requestedAt: null, completedAt: null });
  });

  it('getErasure maps COMPLETED to completed with completedAt', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json(200, {
        status: 200,
        request: { memberId: 'm-1', status: 'COMPLETED', requestedAt: '2026-10-01T00:00:00.000Z', dueAt: '2026-10-31T00:00:00.000Z', completedAt: '2026-10-10T00:00:00.000Z' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const view = await makeRest().getErasure('m-1');

    expect(view).toEqual({
      status: 'completed',
      requestedAt: '2026-10-01T00:00:00.000Z',
      completedAt: '2026-10-10T00:00:00.000Z',
    });
  });

  it('getErasure without ledger state maps to none from a body with no request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const view = await makeRest().getErasure('m-1');

    expect(view).toEqual({ status: 'none', requestedAt: null, completedAt: null });
  });

  it('requestErasure calls POST /members/:id/erasure and passes statusCode 201 through', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json(201, {
        status: 201,
        request: { memberId: 'm-1', status: 'REQUESTED', requestedAt: '2026-10-01T00:00:00.000Z', dueAt: '2026-10-31T00:00:00.000Z' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await makeRest().requestErasure('m-1');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://stub.test/members/m-1/erasure');
    expect(init.method).toBe('POST');
    expect(result.statusCode).toBe(201);
    expect(result.view.status).toBe('pending');
    expect(result.view.requestedAt).toBe('2026-10-01T00:00:00.000Z');
  });

  it('requestErasure throws a 409 conflict as the AdapterError built by request()', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(409, { code: 'ERASURE_CONFLICT', message: 'request ditolak' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(makeRest().requestErasure('m-1')).rejects.toMatchObject({
      name: 'AdapterError',
      statusCode: 409,
    });
  });

  it('cancelErasure calls DELETE /members/:id/erasure and passes statusCode 200 through', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json(200, {
        status: 200,
        request: { memberId: 'm-1', status: 'CANCELLED', requestedAt: '2026-10-01T00:00:00.000Z', dueAt: '2026-10-31T00:00:00.000Z', cancelledAt: '2026-10-05T00:00:00.000Z' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await makeRest().cancelErasure('m-1');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://stub.test/members/m-1/erasure');
    expect(init.method).toBe('DELETE');
    expect(result.statusCode).toBe(200);
    expect(result.view.status).toBe('none');
    expect(result.view.completedAt).toBeNull();
  });

  it('a 500 error on cancelErasure still surfaces as an AdapterError (not swallowed)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(500, { code: 'internal', message: 'kegagalan internal' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(makeRest().cancelErasure('m-1')).rejects.toBeInstanceOf(AdapterError);
  });
});
