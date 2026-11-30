/**
 * Dedicated v413 AC3 tests: route GET /api/v1/trees/:treeId/stats/distribution.
 *
 * Mirrors src/server/places-distribution-api.test.ts (v399): prisma is fully
 * mocked via vi.hoisted so server/index.ts can be imported without
 * DATABASE_URL, and the real express server listens on an ephemeral port and
 * is reached through native fetch.
 *
 * Coverage: 200 multi-country aggregate with k-anonymity k 3 (regions below
 * the threshold drop out, countries pass), a tree without places, living
 * members with privacyStatus private removed from the counts, countries below
 * the threshold dropping out entirely, 401 Bearer challenge, 403
 * FORBIDDEN_TREE, 404 for an empty tree, Cache-Control private, and a minimal
 * prisma select.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  familyTree: { findUnique: vi.fn() },
  treeMember: { findUnique: vi.fn() },
  familyMember: { findMany: vi.fn() },
}));

vi.mock('../../server/db', () => ({ prisma: prismaMock }));

const JWT_SECRET = 'dev-only-insecure-secret-change-me';

function authHeader(userId: string): string {
  return `Bearer ${jwt.sign({ sub: userId }, JWT_SECRET)}`;
}

const USER_1 = { id: 'user-1', email: 'u1@example.test', status: 'active', role: 'member' };
const TREE = { id: 'tree-1' };

interface MemberRow {
  birthPlace: string | null;
  currentLocation: string | null;
  isAlive: boolean;
  privacyStatus: string;
}

function member(place: { birth?: string | null; current?: string | null }, privacy = 'public'): MemberRow {
  return {
    birthPlace: place.birth ?? null,
    currentLocation: place.current ?? null,
    isAlive: true,
    privacyStatus: privacy,
  };
}

// Indonesia x5: Jawa Barat x3 (passes), Jawa Timur x2 (region dropped).
// Malaysia x3 (passes, each region has only 1 so it is empty). Singapore x1
// (country dropped, below the threshold). One member without a place.
function membersFixture(): MemberRow[] {
  return [
    member({ birth: 'Bandung, Jawa Barat, Indonesia' }),
    member({ birth: 'Bekasi, Jawa Barat, Indonesia' }),
    member({ birth: 'Bogor, Jawa Barat, Indonesia' }),
    member({ birth: 'Surabaya, Jawa Timur, Indonesia' }),
    member({ birth: 'Malang, Jawa Timur, Indonesia' }),
    member({ birth: 'Kuala Lumpur, Malaysia' }),
    member({ birth: 'Shah Alam, Selangor, Malaysia' }),
    member({ current: 'Johor Bahru, Malaysia' }),
    member({ birth: 'Singapore' }),
    member({}),
  ];
}

function mockRole(role: string): void {
  prismaMock.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) =>
    where.id === 'user-1' ? USER_1 : null,
  );
  prismaMock.familyTree.findUnique.mockResolvedValue(TREE);
  prismaMock.treeMember.findUnique.mockResolvedValue({
    id: 'tm-1',
    userId: 'user-1',
    treeId: 'tree-1',
    role,
  });
}

function mockNonMember(): void {
  prismaMock.user.findUnique.mockResolvedValue(USER_1);
  prismaMock.familyTree.findUnique.mockResolvedValue(TREE);
  prismaMock.treeMember.findUnique.mockResolvedValue(null);
}

let BASE = '';
let serverHandle: import('node:http').Server | undefined;

interface ApiResult {
  status: number;
  body: Record<string, unknown>;
  cacheControl: string | null;
  wwwAuth: string | null;
}

async function call(path = '/api/v1/trees/tree-1/stats/distribution', withAuth = true): Promise<ApiResult> {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      ...(withAuth ? { authorization: authHeader('user-1') } : {}),
    },
  });
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    body = { raw: text };
  }
  return {
    status: res.status,
    body,
    cacheControl: res.headers.get('cache-control'),
    wwwAuth: res.headers.get('www-authenticate'),
  };
}

// Explicit timeout: importing server/index.ts plus the ics-rotation initial
// pass can exceed the default 10-second hookTimeout on slow machines.
beforeAll(async () => {
  const port = 39000 + Math.floor(Math.random() * 2000);
  BASE = `http://127.0.1:${port}`;
  process.env['API_PORT'] = String(port);
  const proto = (express as unknown as { application: { listen: (...a: unknown[]) => import('node:http').Server } }).application;
  const origListen = proto.listen;
  proto.listen = function (this: unknown, ...a: unknown[]) {
    serverHandle = origListen.apply(this, a);
    return serverHandle;
  } as typeof proto.listen;
  await import('../../server/index');
  const deadline = Date.now() + 8000;
  for (;;) {
    try {
      const probe = await fetch(`${BASE}/api/v1/auth/session`, {
        headers: { authorization: authHeader('user-1') },
      });
      if (probe.status === 401 || probe.ok) break;
    } catch {
      /* not ready */
    }
    if (Date.now() > deadline) throw new Error('server failed to start');
    await new Promise((r) => setTimeout(r, 200));
  }
}, 30000);

afterAll(async () => {
  if (serverHandle) {
    await new Promise<void>((resolve) => serverHandle!.close(() => resolve()));
  }
});

beforeEach(() => {
  vi.clearAllMocks();
  mockRole('editor');
  prismaMock.familyMember.findMany.mockResolvedValue(membersFixture());
});

describe('GET /api/v1/trees/:treeId/stats/distribution', () => {
  it('401 without Authorization with a Bearer challenge', async () => {
    const res = await call('/api/v1/trees/tree-1/stats/distribution', false);
    expect(res.status).toBe(401);
    expect(res.body['code']).toBe('UNAUTHORIZED');
    expect(res.wwwAuth).toBe('Bearer');
  });

  it('403 for a non-member of the tree, the familyMember query never runs', async () => {
    mockNonMember();
    const res = await call();
    expect(res.status).toBe(403);
    expect(res.body['code']).toBe('FORBIDDEN_TREE');
    expect(prismaMock.familyMember.findMany).not.toHaveBeenCalled();
  });

  it('404 when the tree does not exist', async () => {
    mockRole('viewer');
    prismaMock.familyTree.findUnique.mockResolvedValue(null);
    const res = await call('/api/v1/trees/tree-404/stats/distribution');
    expect(res.status).toBe(404);
    expect(res.body['code']).toBe('NOT_FOUND');
  });

  it('200 multi-country aggregate: Indonesia x5 passes, the Jawa Timur region with x2 drops, Singapore x1 drops', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    const countries = res.body['countries'] as Array<Record<string, unknown>>;
    expect(res.body['totalWithPlace']).toBe(9);
    expect(res.body['excludedNoPlace']).toBe(1);
    expect(countries).toEqual([
      {
        country: 'indonesia',
        count: 5,
        regions: [{ region: 'jawa barat', count: 3 }],
      },
      { country: 'malaysia', count: 3, regions: [] },
    ]);
  });

  it('tree without places: countries empty, excludedNoPlace counts them all', async () => {
    prismaMock.familyMember.findMany.mockResolvedValue([
      member({}),
      member({ birth: null, current: null }),
      member({ birth: '   ' }),
      member({}),
    ]);
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.body['countries']).toEqual([]);
    expect(res.body['totalWithPlace']).toBe(0);
    expect(res.body['excludedNoPlace']).toBe(4);
  });

  it('living members with privacyStatus private are removed from the counts', async () => {
    // One extra private member in Jawa Barat: if counted, Indonesia would be
    // 6 and Jawa Barat 4. Expected: still 5 and 3, total 9.
    prismaMock.familyMember.findMany.mockResolvedValue([
      ...membersFixture(),
      member({ birth: 'Depok, Jawa Barat, Indonesia' }, 'private'),
    ]);
    const res = await call();
    expect(res.status).toBe(200);
    const countries = res.body['countries'] as Array<Record<string, unknown>>;
    expect(res.body['totalWithPlace']).toBe(9);
    expect(countries[0]).toEqual({
      country: 'indonesia',
      count: 5,
      regions: [{ region: 'jawa barat', count: 3 }],
    });
  });

  it('a country with a count below 3 disappears entirely from countries', async () => {
    prismaMock.familyMember.findMany.mockResolvedValue([
      member({ birth: 'Bandung, Jawa Barat, Indonesia' }),
      member({ birth: 'Semarang, Jawa Tengah, Indonesia' }),
      member({ birth: 'Denpasar, Bali, Indonesia' }),
      member({ birth: 'Hanoi, Vietnam' }),
      member({ birth: 'Da Nang, Vietnam' }),
    ]);
    const res = await call();
    expect(res.status).toBe(200);
    const countries = res.body['countries'] as Array<Record<string, unknown>>;
    expect(countries).toEqual([
      {
        country: 'indonesia',
        count: 3,
        regions: [],
      },
    ]);
    expect(JSON.stringify(res.body)).not.toContain('vietnam');
    expect(res.body['totalWithPlace']).toBe(5);
    expect(res.body['excludedNoPlace']).toBe(0);
  });

  it('Cache-Control private without a positive max-age', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.cacheControl).toContain('private');
    expect(/max-age=\d/.test(res.cacheControl ?? '')).toBe(false);
    expect(res.cacheControl).not.toContain('s-maxage');
  });

  it('the prisma select takes only aggregate fields, no member identity', async () => {
    await call();
    expect(prismaMock.familyMember.findMany).toHaveBeenCalledWith({
      where: { treeId: 'tree-1' },
      select: { birthPlace: true, currentLocation: true, isAlive: true, privacyStatus: true },
    });
    const serialized = JSON.stringify(await call().then((r) => r.body));
    expect(serialized).not.toContain('displayName');
    expect(serialized).not.toContain('birthDate');
  });
});
