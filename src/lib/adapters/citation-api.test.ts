import { describe, it, expect, vi, afterEach } from 'vitest';
import { getCitationApi, setAdapter, resetAdapter } from './index';
import { RestAdapter } from './rest.adapter';
import { MockAdapter } from './mock.adapter';
import type { CitationSpec } from './types';

/**
 * v155-iii-a: pin the adapter citation surface. Test focus: the factory
 * contract of getCitationApi (null for non-server adapters, an instance for
 * RestAdapter), verbatim pointer and whole-spec pass-through to the
 * /api/v1 routes, LifeEvent ordering before the citation, both the string
 * and void return shapes accepted, and never throwing on network failure.
 */

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const makeRest = () => new RestAdapter({ baseUrl: 'http://stub.test' });

const specPenuh: CitationSpec = {
  sourceId: 'src_1',
  sourcePointer: '@I12@',
  page: '12',
  quay: '2',
  note: 'akta lahir',
  eventType: 'BIRTH',
  memberId: 'mem_1',
  partnerMemberId: 'mem_2',
};

afterEach(() => {
  vi.unstubAllGlobals();
  resetAdapter();
});

describe('getCitationApi (factory)', () => {
  it('null for a mock adapter without a server backend', () => {
    setAdapter(new MockAdapter());
    expect(getCitationApi()).toBeNull();
  });

  it('not null for RestAdapter and returns the active instance', () => {
    const rest = makeRest();
    setAdapter(rest);
    const api = getCitationApi();
    expect(api).not.toBeNull();
    expect(api).toBe(rest);
  });
});

describe('RestAdapter citation surface', () => {
  it('upsertSource passes the pointer through verbatim to the sources/upsert route', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { id: 'src_baru' }));
    vi.stubGlobal('fetch', fetchMock);

    const id = await makeRest().upsertSource('tree_1', '@S7@');

    expect(id).toBe('src_baru');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://stub.test/trees/tree_1/sources/upsert');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(String(init.body))).toEqual({ pointer: '@S7@' });
  });

  it('upsertCitation passes the whole spec field by field to the citations/upsert route', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { id: 'cit_9' }));
    vi.stubGlobal('fetch', fetchMock);

    const id = await makeRest().upsertCitation('tree_1', specPenuh);

    expect(id).toBe('cit_9');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://stub.test/trees/tree_1/citations/upsert');
    const sent = JSON.parse(String(init.body)) as CitationSpec;
    expect(sent.eventType).toBe('BIRTH');
    expect(sent.memberId).toBe('mem_1');
    expect(sent.partnerMemberId).toBe('mem_2');
    expect(sent.sourceId).toBe('src_1');
    expect(sent.sourcePointer).toBe('@I12@');
    expect(sent.page).toBe('12');
    expect(sent.quay).toBe('2');
    expect(sent.note).toBe('akta lahir');
  });

  it('upsertLifeEvent is called before upsertCitation when both are sequenced', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json(200, { id: 'evt_1' }))
      .mockResolvedValueOnce(json(200, { id: 'cit_1' }));
    vi.stubGlobal('fetch', fetchMock);

    const adapter = makeRest();
    const eventId = await adapter.upsertLifeEvent('tree_1', 'mem_1', 'BIRTH', 'mem_2');
    const citationId = await adapter.upsertCitation('tree_1', specPenuh);

    expect(eventId).toBe('evt_1');
    expect(citationId).toBe('cit_1');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstUrl = fetchMock.mock.calls[0][0] as string;
    const secondUrl = fetchMock.mock.calls[1][0] as string;
    expect(firstUrl).toContain('/life-events/upsert');
    expect(secondUrl).toContain('/citations/upsert');
  });

  it('both the string and void return shapes are accepted on upsertCitation', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(200, {})));
    const tanpaId = await makeRest().upsertCitation('tree_1', specPenuh);
    expect(tanpaId).toBeUndefined();

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(200, { id: 'cit_2' })));
    const denganId = await makeRest().upsertCitation('tree_1', specPenuh);
    expect(denganId).toBe('cit_2');
  });

  it('upsertLifeEvent sends optional fields only when present', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, { id: 'evt_2' }));
    vi.stubGlobal('fetch', fetchMock);

    const id = await makeRest().upsertLifeEvent('tree_2', 'mem_3', 'MARRIAGE');

    expect(id).toBe('evt_2');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://stub.test/trees/tree_2/life-events/upsert');
    expect(JSON.parse(String(init.body))).toEqual({ memberId: 'mem_3', eventType: 'MARRIAGE' });
  });

  it('network error on upsertSource does not throw, returns an empty string', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

    const id = await makeRest().upsertSource('tree_1', '@S1@');
    expect(id).toBe('');
  });

  it('network error on upsertCitation and upsertLifeEvent does not throw', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    const adapter = makeRest();

    const cit = await adapter.upsertCitation('tree_1', specPenuh);
    expect(cit).toBeUndefined();

    const evt = await adapter.upsertLifeEvent('tree_1', 'mem_1', 'DEATH');
    expect(evt).toBe('');
  });

  it('an HTTP 500 error response does not throw on upsertSource', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(500, { message: 'boom' })));

    const id = await makeRest().upsertSource('tree_1', '@S2@');
    expect(id).toBe('');
  });
});
