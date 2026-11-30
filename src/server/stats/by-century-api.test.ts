/**
 * Dedicated stats by-century route tests from LifeEvent v383
 * (GET /api/v1/trees/:treeId/stats/births-by-century,
 *  /deaths-by-century, /weddings-by-century, /divorces-by-century).
 *
 * Mirrors src/server/stats/marriage-months-api.test.ts (v291): prisma is
 * fully mocked via vi.hoisted so server/index.ts can be imported without
 * DATABASE_URL and without a generated prisma client. The express server
 * listen call is intercepted to capture the handle, then the server is
 * loaded via an import of server/index.ts and reached through native fetch.
 *
 * Firm contract ACs v383: 401 Bearer challenge, 403 FORBIDDEN_TREE without
 * WWW-Authenticate, 200 aggregate payload { centuries, total, undated } from
 * compute*ByCenturyFromEvents (only complete EXACT year-month-day dates
 * count; partial precision falls back to undated per the ADR 0011 honesty
 * rule), weddings and divorces only paired MARRIAGE/DIVORCE events
 * (partnerMemberId not null), and 304 replaying ETag and Cache-Control.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  familyTree: { findUnique: vi.fn() },
  treeMember: { findUnique: vi.fn() },
  lifeEvent: { findMany: vi.fn() },
}));

vi.mock('../../../server/db', () => ({ prisma: prismaMock }));

const JWT_SECRET = 'dev-only-insecure-secret-change-me';

function authHeader(userId: string): string {
  return `Bearer ${jwt.sign({ sub: userId }, JWT_SECRET)}`;
}

const USER = { id: 'user-1', email: 'u@example.test', status: 'active', role: 'owner' };
const TREE = { id: 'tree-1' };

const PATH_BIRTHS = '/api/v1/trees/tree-1/stats/births-by-century';
const PATH_DEATHS = '/api/v1/trees/tree-1/stats/deaths-by-century';
const PATH_WEDDINGS = '/api/v1/trees/tree-1/stats/weddings-by-century';
const PATH_DIVORCES = '/api/v1/trees/tree-1/stats/divorces-by-century';

let BASE = '';
let serverHandle: import('node:http').Server | undefined;

interface GetResult {
  status: number;
  rawText: string;
  body: Record<string, unknown>;
  etag: string | null;
  cacheControl: string | null;
  wwwAuthenticate: string | null;
}

async function get(path: string, headers: Record<string, string> = {}): Promise<GetResult> {
  const res = await fetch(`${BASE}${path}`, { headers });
  const text = await res.text();
  return {
    status: res.status,
    rawText: text,
    body: text.length === 0 ? {} : (JSON.parse(text) as Record<string, unknown>),
    etag: res.headers.get('etag'),
    cacheControl: res.headers.get('cache-control'),
    wwwAuthenticate: res.headers.get('www-authenticate'),
  };
}

function mockGuardAman(): void {
  prismaMock.user.findUnique.mockResolvedValue(USER);
  prismaMock.familyTree.findUnique.mockResolvedValue(TREE);
  prismaMock.treeMember.findUnique.mockResolvedValue(null);
}

interface EventRow {
  memberId: string;
  partnerMemberId: string | null;
  date: {
    dateKind: string;
    yearStart: number | null;
    monthStart: number | null;
    dayStart: number | null;
  } | null;
}

function ev(
  memberId: string,
  partnerMemberId: string | null,
  dateKind: string,
  yearStart: number | null,
  monthStart: number | null,
  dayStart: number | null
): EventRow {
  return { memberId, partnerMemberId, date: { dateKind, yearStart, monthStart, dayStart } };
}

/** Aggregate payload shape: exactly three keys, total consistent with the centuries. */
function expectStrukturAgregat(body: Record<string, unknown>): void {
  expect(Object.keys(body)).toEqual(['centuries', 'total', 'undated']);
  const centuries = body['centuries'] as { century: string; count: number }[];
  const total = centuries.reduce((acc, c) => acc + c.count, 0);
  expect(body['total']).toBe(total);
}

beforeAll(async () => {
  const port = 40600 + (process.pid % 600);
  BASE = `http://127.0.0.1:${port}`;
  process.env['API_PORT'] = String(port);
  const proto = (express as unknown as { application: { listen: (...a: unknown[]) => import('node:http').Server } }).application;
  const origListen = proto.listen;
  proto.listen = function (this: unknown, ...args: unknown[]) {
    serverHandle = origListen.apply(this, args);
    return serverHandle;
  } as typeof proto.listen;
  await import('../../../server/index');
  const deadline = Date.now() + 5000;
  for (;;) {
    try {
      await fetch(`${BASE}/`);
      break;
    } catch {
      if (Date.now() > deadline) throw new Error('server test not ready within 5 seconds');
      await new Promise((r) => setTimeout(r, 100));
    }
  }
}, 30000);

afterAll(async () => {
  await new Promise<void>((resolve) => {
    if (!serverHandle) return resolve();
    serverHandle.close(() => resolve());
  });
});

describe('v383 stats by-century endpoints', () => {
  it('401 without credentials with a WWW-Authenticate: Bearer header', async () => {
    prismaMock.user.findUnique.mockResolvedValue(USER);
    prismaMock.familyTree.findUnique.mockResolvedValue(TREE);
    const { status, wwwAuthenticate } = await get(PATH_BIRTHS);
    expect(status).toBe(401);
    expect(wwwAuthenticate).toBe('Bearer');
  });

  it('403 for a non-member without a WWW-Authenticate header, code FORBIDDEN_TREE', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ ...USER, role: 'member' });
    prismaMock.familyTree.findUnique.mockResolvedValue(TREE);
    prismaMock.treeMember.findUnique.mockResolvedValue(null);
    const { status, body, wwwAuthenticate } = await get(PATH_BIRTHS, { authorization: authHeader('user-1') });
    expect(status).toBe(403);
    expect(body['code']).toBe('FORBIDDEN_TREE');
    expect(wwwAuthenticate).toBeNull();
  });

  it('200 births-by-century: two complete EXACT dates in different centuries count, partial EXACT falls back to undated', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', null, 'EXACT', 1875, 3, 12),
      ev('b', null, 'EXACT', 1990, 7, 4),
      ev('c', null, 'EXACT', 1955, null, null),
    ] as EventRow[]);
    const { status, body } = await get(PATH_BIRTHS, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(prismaMock.lifeEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ eventType: 'BIRTH' }),
      })
    );
    expect(body['centuries']).toEqual([
      { century: '1800', count: 1 },
      { century: '1900', count: 1 },
    ]);
    expect(body['total']).toBe(2);
    expect(body['undated']).toBe(1);
    expectStrukturAgregat(body);
  });

  it('200 deaths-by-century: two complete EXACT dates in different centuries count, partial EXACT falls back to undated', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', null, 'EXACT', 1821, 11, 30),
      ev('b', null, 'EXACT', 2001, 1, 15),
      ev('c', null, 'EXACT', 1970, 6, null),
    ] as EventRow[]);
    const { status, body } = await get(PATH_DEATHS, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(prismaMock.lifeEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ eventType: 'DEATH' }),
      })
    );
    expect(body['centuries']).toEqual([
      { century: '1800', count: 1 },
      { century: '2000', count: 1 },
    ]);
    expect(body['total']).toBe(2);
    expect(body['undated']).toBe(1);
    expectStrukturAgregat(body);
  });

  it('200 weddings-by-century: only paired MARRIAGE events (partnerMemberId not null) are queried and counted', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', 'b', 'EXACT', 1910, 5, 20),
      ev('c', 'd', 'EXACT', 1999, 12, 31),
    ] as EventRow[]);
    const { status, body } = await get(PATH_WEDDINGS, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(prismaMock.lifeEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ eventType: 'MARRIAGE', partnerMemberId: { not: null } }),
      })
    );
    expect(body['centuries']).toEqual([
      { century: '1900', count: 2 },
    ]);
    expect(body['total']).toBe(2);
    expect(body['undated']).toBe(0);
    expectStrukturAgregat(body);
  });

  it('200 divorces-by-century: two paired divorces in different centuries count', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', 'b', 'EXACT', 1925, 4, 2),
      ev('c', 'd', 'EXACT', 2010, 8, 9),
    ] as EventRow[]);
    const { status, body } = await get(PATH_DIVORCES, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(prismaMock.lifeEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ eventType: 'DIVORCE', partnerMemberId: { not: null } }),
      })
    );
    expect(body['centuries']).toEqual([
      { century: '1900', count: 1 },
      { century: '2000', count: 1 },
    ]);
    expect(body['total']).toBe(2);
    expect(body['undated']).toBe(0);
    expectStrukturAgregat(body);
  });

  it('200 an event without a date (date null) falls back to undated', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      { memberId: 'a', partnerMemberId: 'b', date: null } as EventRow,
      { memberId: 'c', partnerMemberId: null, date: null } as EventRow,
    ] as EventRow[]);
    const { status, body } = await get(PATH_WEDDINGS, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['centuries']).toEqual([]);
    expect(body['total']).toBe(0);
    expect(body['undated']).toBe(2);
    expectStrukturAgregat(body);
  });

  it('304 replays ETag and Cache-Control when If-None-Match matches, with an empty body', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', null, 'EXACT', 1931, 9, 30),
    ] as EventRow[]);
    const first = await get(PATH_DEATHS, { authorization: authHeader('user-1') });
    expect(first.status).toBe(200);
    const etag = first.etag ?? '';
    const bareHex = etag.replace(/^W\//, '').replaceAll('"', '');
    const second = await get(PATH_DEATHS, { authorization: authHeader('user-1'), 'if-none-match': bareHex });
    expect(second.status).toBe(304);
    expect(second.rawText).toBe('');
    expect(second.etag).toBe(etag);
    expect(second.cacheControl).toBe('private, no-cache');
  });

  it('500 on an error path returns code BIRTHS_BY_CENTURY_ERROR', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockRejectedValueOnce(new Error('db boom'));
    const { status, body } = await get(PATH_BIRTHS, { authorization: authHeader('user-1') });
    expect(status).toBe(500);
    expect(body['code']).toBe('BIRTHS_BY_CENTURY_ERROR');
    expect(body['message']).toContain('db boom');
  });

  it('200 carries the exact Cache-Control private no-cache and a quoted strong 64-hex ETag', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', 'b', 'EXACT', 1988, 4, 17),
    ] as EventRow[]);
    const { status, etag, cacheControl } = await get(PATH_DIVORCES, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(cacheControl).toBe('private, no-cache');
    expect(etag).toMatch(/^"[0-9a-f]{64}"$/);
  });
});

describe('v384 stats by-century STATS_READ_SOURCE switch', () => {
  const ORIGINAL = process.env['STATS_READ_SOURCE'];

  function setSource(raw: string | undefined): void {
    if (raw === undefined) {
      delete process.env['STATS_READ_SOURCE'];
    } else {
      process.env['STATS_READ_SOURCE'] = raw;
    }
  }

  afterEach(() => {
    setSource(ORIGINAL);
  });

  it('default (env undefined): births are served by the entity path, payload shape identical', async () => {
    setSource(undefined);
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', null, 'EXACT', 1875, 3, 12),
      ev('b', null, 'EXACT', 1955, null, null),
    ] as EventRow[]);
    const { status, body } = await get(PATH_BIRTHS, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['centuries']).toEqual([{ century: '1800', count: 1 }]);
    expect(body['total']).toBe(1);
    expect(body['undated']).toBe(1);
    expectStrukturAgregat(body);
  });

  it('legacy: births payload has the same shape as the entity path (same cases, same numbers)', async () => {
    setSource('legacy');
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', null, 'EXACT', 1875, 3, 12),
      ev('b', null, 'EXACT', 1955, null, null),
    ] as EventRow[]);
    const { status, body } = await get(PATH_BIRTHS, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['centuries']).toEqual([{ century: '1800', count: 1 }]);
    expect(body['total']).toBe(1);
    expect(body['undated']).toBe(1);
    expectStrukturAgregat(body);
  });

  it('legacy: weddings familyId uses the subjectId<partnerId parity pattern, payload identical to entity', async () => {
    setSource('legacy');
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', 'b', 'EXACT', 1910, 5, 20),
      ev('c', null, 'EXACT', 1999, 12, 31),
    ] as EventRow[]);
    const { status, body } = await get(PATH_WEDDINGS, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['centuries']).toEqual([
      { century: '1900', count: 2 },
    ]);
    expect(body['total']).toBe(2);
    expect(body['undated']).toBe(0);
    expectStrukturAgregat(body);
  });

  it('legacy: divorces payload is valid and 304 ETag still works', async () => {
    setSource('legacy');
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', 'b', 'EXACT', 1925, 4, 2),
    ] as EventRow[]);
    const first = await get(PATH_DIVORCES, { authorization: authHeader('user-1') });
    expect(first.status).toBe(200);
    expect(first.body['centuries']).toEqual([{ century: '1900', count: 1 }]);
    const etag = first.etag ?? '';
    const bareHex = etag.replace(/^W\//, '').replaceAll('"', '');
    const second = await get(PATH_DIVORCES, { authorization: authHeader('user-1'), 'if-none-match': bareHex });
    expect(second.status).toBe(304);
    expect(second.etag).toBe(etag);
  });

  it('an unknown env value falls back to entity (default), not an error', async () => {
    setSource('postgres');
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', null, 'EXACT', 1875, 3, 12),
    ] as EventRow[]);
    const { status, body } = await get(PATH_BIRTHS, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['centuries']).toEqual([{ century: '1800', count: 1 }]);
  });
});
