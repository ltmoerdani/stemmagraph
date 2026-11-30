/**
 * Dedicated marriage-months route tests v291 phase ii
 * (GET /api/v1/trees/:treeId/stats/marriage-months).
 *
 * Mirrors src/server/stats/family-size-api.test.ts (v288): prisma is fully
 * mocked via vi.hoisted so server/index.ts can be imported without
 * DATABASE_URL and without a generated prisma client. The real express
 * server listens on an ephemeral port (API_PORT) and is reached through
 * native fetch.
 *
 * Firm contract ACs v291: 401 Bearer challenge, 403 FORBIDDEN_TREE without
 * WWW-Authenticate, 200 distribution over the 12 GEDCOM keys JAN..DEC with
 * empty months at zero, non-EXACT dates with a month still count (any
 * dateKind as long as monthStart is 1..12), year-only dates and undated
 * events fall back to excludedCount, greedy per-person dedup after the
 * canonical sort (the earliest pair wins; pairs dropped by dedup do NOT
 * land in excludedCount, webtrees anchor semantics), 304 replaying ETag and
 * Cache-Control, 500 on a mocked error path, and response keys exactly the
 * three aggregates with no per-member fields.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  familyTree: { findUnique: vi.fn() },
  treeMember: { findUnique: vi.fn() },
  lifeEvent: { findMany: vi.fn() },
  familyRelationship: { findMany: vi.fn() },
}));

vi.mock('../../../server/db', () => ({ prisma: prismaMock }));

const JWT_SECRET = 'dev-only-insecure-secret-change-me';

function authHeader(userId: string): string {
  return `Bearer ${jwt.sign({ sub: userId }, JWT_SECRET)}`;
}

const USER = { id: 'user-1', email: 'u@example.test', status: 'active', role: 'owner' };
const TREE = { id: 'tree-1' };

const PATH = '/api/v1/trees/tree-1/stats/marriage-months';

let BASE = '';
let serverHandle: import('node:http').Server | undefined;

interface GetResult {
  status: number;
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
  partnerMemberId: string;
  date: {
    dateKind: string;
    yearStart: number | null;
    monthStart: number | null;
    dayStart: number | null;
  } | null;
}

function ev(
  memberId: string,
  partnerMemberId: string,
  dateKind: string,
  yearStart: number | null,
  monthStart: number | null,
  dayStart: number | null
): EventRow {
  return { memberId, partnerMemberId, date: { dateKind, yearStart, monthStart, dayStart } };
}

const DISTRIBUSI_NOL = {
  JAN: 0, FEB: 0, MAR: 0, APR: 0, MAY: 0, JUN: 0,
  JUL: 0, AUG: 0, SEP: 0, OCT: 0, NOV: 0, DEC: 0,
};

beforeAll(async () => {
  const port = 39200 + (process.pid % 600);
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
});

afterAll(async () => {
  await new Promise<void>((resolve) => {
    if (!serverHandle) return resolve();
    serverHandle.close(() => resolve());
  });
});

describe('v291 marriage-months endpoint', () => {
  it('401 without credentials with a WWW-Authenticate: Bearer header', async () => {
    prismaMock.user.findUnique.mockResolvedValue(USER);
    prismaMock.familyTree.findUnique.mockResolvedValue(TREE);
    const { status, wwwAuthenticate } = await get(PATH);
    expect(status).toBe(401);
    expect(wwwAuthenticate).toBe('Bearer');
  });

  it('403 for a non-member without a WWW-Authenticate header', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ ...USER, role: 'member' });
    prismaMock.familyTree.findUnique.mockResolvedValue(TREE);
    prismaMock.treeMember.findUnique.mockResolvedValue(null);
    const { status, body, wwwAuthenticate } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(403);
    expect(body['code']).toBe('FORBIDDEN_TREE');
    expect(wwwAuthenticate).toBeNull();
  });

  it('200 two marriages in different months: distribution and marriageCount are correct', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', 'b', 'EXACT', 1990, 5, 12),
      ev('c', 'd', 'EXACT', 2001, 11, 2),
    ] as EventRow[]);
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['marriageCount']).toBe(2);
    expect(body['excludedCount']).toBe(0);
    expect(body['countsByMonth']).toEqual({ ...DISTRIBUSI_NOL, MAY: 1, NOV: 1 });
  });

  it('200 countsByMonth keys are exactly the 12 GEDCOM codes in JAN to DEC order', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([]);
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(Object.keys(body['countsByMonth'] as Record<string, number>)).toEqual([
      'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
    ]);
    expect(body['marriageCount']).toBe(0);
  });

  it('200 non-EXACT with a month (ABOUT) still counts, deliberately different from v280', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', 'b', 'ABOUT', 1985, 3, null),
    ] as EventRow[]);
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['marriageCount']).toBe(1);
    expect(body['excludedCount']).toBe(0);
    expect(body['countsByMonth']).toEqual({ ...DISTRIBUSI_NOL, MAR: 1 });
  });

  it('200 year-only (monthStart null) drops from the counts and lands in excludedCount', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', 'b', 'EXACT', 1970, null, null),
      ev('c', 'd', 'EXACT', 1980, 7, 4),
    ] as EventRow[]);
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['marriageCount']).toBe(1);
    expect(body['excludedCount']).toBe(1);
    expect(body['countsByMonth']).toEqual({ ...DISTRIBUSI_NOL, JUL: 1 });
  });

  it('200 an event without a date (date null) drops and lands in excludedCount', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      { memberId: 'a', partnerMemberId: 'b', date: null } as EventRow,
    ] as EventRow[]);
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['marriageCount']).toBe(0);
    expect(body['excludedCount']).toBe(1);
    expect(body['countsByMonth']).toEqual(DISTRIBUSI_NOL);
  });

  it('200 greedy per-person dedup: the same person in two pairs, the earliest pair wins', async () => {
    mockGuardAman();
    // 'a' married 'b' in 1990 and 'c' in 1995;
    // the 1990 pair counts, the 1995 pair is dropped by dedup (not excluded).
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', 'c', 'EXACT', 1995, 6, 1),
      ev('a', 'b', 'EXACT', 1990, 8, 9),
    ] as EventRow[]);
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['marriageCount']).toBe(1);
    expect(body['excludedCount']).toBe(0);
    expect(body['countsByMonth']).toEqual({ ...DISTRIBUSI_NOL, AUG: 1 });
  });

  it('200 input order does not change the result (canonical sort determinism)', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('p', 'q', 'EXACT', 2000, 12, 25),
      ev('r', 's', 'EXACT', 2000, 1, 1),
    ] as EventRow[]);
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['countsByMonth']).toEqual({ ...DISTRIBUSI_NOL, JAN: 1, DEC: 1 });
  });

  it('304 replays ETag and Cache-Control when If-None-Match matches', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', 'b', 'EXACT', 1991, 9, 30),
    ] as EventRow[]);
    const first = await get(PATH, { authorization: authHeader('user-1') });
    expect(first.status).toBe(200);
    const etag = first.etag ?? '';
    const bareHex = etag.replace(/^W\//, '').replaceAll('"', '');
    const second = await get(PATH, { authorization: authHeader('user-1'), 'if-none-match': bareHex });
    expect(second.status).toBe(304);
    expect(second.etag).toBe(etag);
    expect(second.cacheControl).toBe('private, no-cache');
  });

  it('200 response keys are exactly the three aggregates with no per-member fields', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('member-rahasia', 'partner-rahasia', 'EXACT', 1999, 2, 2),
    ] as EventRow[]);
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(Object.keys(body)).toEqual(['countsByMonth', 'marriageCount', 'excludedCount']);
    expect(JSON.stringify(body)).not.toContain('member-rahasia');
    expect(JSON.stringify(body)).not.toContain('partner-rahasia');
  });

  it('500 on an error path returns code MARRIAGE_MONTHS_ERROR', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockRejectedValueOnce(new Error('db boom'));
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(500);
    expect(body['code']).toBe('MARRIAGE_MONTHS_ERROR');
    expect(body['message']).toContain('db boom');
  });

  it('200 carries the exact Cache-Control private no-cache and a strong 64-hex ETag', async () => {
    mockGuardAman();
    prismaMock.lifeEvent.findMany.mockResolvedValue([
      ev('a', 'b', 'EXACT', 1988, 4, 17),
    ] as EventRow[]);
    const { status, etag, cacheControl } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(cacheControl).toBe('private, no-cache');
    expect(etag).toMatch(/^"[0-9a-f]{64}"$/);
  });
});
