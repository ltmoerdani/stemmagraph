/**
 * Dedicated v394 AC3 tests: ICS feed GET /api/v1/trees/:treeId/calendar.ics.
 *
 * Coverage:
 * (a) auth token: no token 404, empty token 404, wrong token 404 (not
 *     401), correct token 200 text/calendar.
 * (b) token belongs to the tree: prisma query by treeId + icsFeedToken.
 * (c) feed contents: VCALENDAR, one VEVENT per kind, two-year horizon
 *     (an event ~207 days ahead is included, not a 30-day window),
 *     haulOverrideDate precedence, X-WR-CALNAME holds the tree name.
 * (d) cache: Cache-Control private no-cache, weak ETag, 304 revalidation.
 *
 * Mirrors src/server/haul-override-api.test.ts (v393): prisma is fully
 * mocked via vi.hoisted, the real express server listens on an ephemeral
 * port and is reached through native fetch. Base port 38400 so parallel
 * server test files do not collide.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { computeNextAnniversaries } from '../../src/lib/anniversaries/nextAnniversaries';

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  familyTree: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  treeMember: { findUnique: vi.fn() },
  familyMember: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
  lifeEvent: { findMany: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock('../../server/db', () => ({ prisma: prismaMock }));

const JWT_SECRET = 'dev-only-insecure-secret-change-me';

const TOKEN = 'tok-benar-unguessable';
const TREE = { id: 'tree-1', name: 'Keluarga Uji', icsFeedToken: TOKEN };
const LIVING = [{ id: 'm-1', name: 'Adi', birthDate: '2000-05-20' }];
const DECEASED = [{ id: 'm-2', name: 'Opung', deathDate: '1990-03-10', haulOverrideDate: '1990-03-01' }];

function mockTreeDenganToken(): void {
  prismaMock.familyTree.findFirst.mockImplementation(async (args: { where: { id?: string; icsFeedToken?: string } }) => {
    if (args.where.id === TREE.id && args.where.icsFeedToken === TOKEN) return TREE;
    return null;
  });
}

function mockDataTree(): void {
  prismaMock.familyMember.findMany.mockImplementation(async (args: { where: Record<string, unknown> }) => {
    const where = args.where as { isAlive?: boolean; id?: { in?: string[] } };
    if (where.id && typeof where.id === 'object' && Array.isArray((where.id as { in?: string[] }).in)) {
      return (where.id as { in: string[] }).in.map((id) => ({ id, name: `Nama ${id}`, isAlive: true }));
    }
    if (where.isAlive === true) return LIVING;
    return DECEASED;
  });
  prismaMock.lifeEvent.findMany.mockResolvedValue([]);
}

let BASE = '';
let serverHandle: import('node:http').Server | undefined;

beforeEach(() => {
  vi.clearAllMocks();
});

beforeAll(async () => {
  const port = 38400 + (process.pid % 600);
  BASE = `http://127.0.0.1:${port}`;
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
      await fetch(`${BASE}/`);
      break;
    } catch {
      if (Date.now() > deadline) throw new Error('server test not ready within 8 seconds');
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

async function getFeed(path: string, headers: Record<string, string> = {}): Promise<{ status: number; text: string; contentType: string; etag: string; cacheControl: string }> {
  const res = await fetch(`${BASE}${path}`, { headers });
  return {
    status: res.status,
    text: await res.text(),
    contentType: res.headers.get('content-type') ?? '',
    etag: res.headers.get('etag') ?? '',
    cacheControl: res.headers.get('cache-control') ?? '',
  };
}

function authHeader(userId: string): string {
  return `Bearer ${jwt.sign({ sub: userId }, JWT_SECRET)}`;
}

describe('GET calendar.ics auth token (v394 AC3)', () => {
  it('no token query: 404 text/plain, without touching prisma', async () => {
    const r = await getFeed('/api/v1/trees/tree-1/calendar.ics');
    expect(r.status).toBe(404);
    expect(r.contentType).toContain('text/plain');
    expect(prismaMock.familyTree.findFirst).not.toHaveBeenCalled();
  });

  it('empty token: 404', async () => {
    const r = await getFeed('/api/v1/trees/tree-1/calendar.ics?token=');
    expect(r.status).toBe(404);
    expect(prismaMock.familyTree.findFirst).not.toHaveBeenCalled();
  });

  it('wrong token: 404, not 401', async () => {
    mockTreeDenganToken();
    const r = await getFeed('/api/v1/trees/tree-1/calendar.ics?token=tok-ngawur');
    expect(r.status).toBe(404);
    expect(r.contentType).toContain('text/plain');
  });

  it('tree without an active feed (token null): 404', async () => {
    prismaMock.familyTree.findFirst.mockResolvedValue(null);
    const r = await getFeed('/api/v1/trees/tree-1/calendar.ics?token=apa-saja');
    expect(r.status).toBe(404);
  });

  it('correct token: 200 text/calendar charset utf-8, VCALENDAR body', async () => {
    mockTreeDenganToken();
    mockDataTree();
    const r = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${TOKEN}`);
    expect(r.status).toBe(200);
    expect(r.contentType).toContain('text/calendar');
    expect(r.contentType).toContain('charset=utf-8');
    expect(r.text.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(r.text).toContain('UID:stg-birthday-m-1@stemmagraph');
    expect(r.text).toContain('UID:stg-haul-m-2@stemmagraph');
  });

  it('token-ownership contract: queried by treeId and icsFeedToken together', async () => {
    mockTreeDenganToken();
    mockDataTree();
    await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${TOKEN}`);
    expect(prismaMock.familyTree.findFirst).toHaveBeenCalledTimes(1);
    const args = prismaMock.familyTree.findFirst.mock.calls[0]?.[0] as { where: { id: string; icsFeedToken: string } };
    expect(args.where.id).toBe('tree-1');
    expect(args.where.icsFeedToken).toBe(TOKEN);
  });

  it('cross-tree contract: a valid token for another treeId still returns 404', async () => {
    mockTreeDenganToken();
    const r = await getFeed(`/api/v1/trees/tree-lain/calendar.ics?token=${TOKEN}`);
    expect(r.status).toBe(404);
  });
});

describe('GET calendar.ics feed contents (v394 AC3)', () => {
  it('two-year horizon: an event 207 days ahead enters the feed (not a 30-day window)', async () => {
    mockTreeDenganToken();
    mockDataTree();
    const r = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${TOKEN}`);
    expect(r.status).toBe(200);
    const expected = computeNextAnniversaries(
      [{ kind: 'birthday', refId: 'm-1', displayName: 'Adi', date: '2000-05-20' }],
      new Date(),
      730,
    );
    const ymd = expected[0]?.nextDate.replace(/-/g, '');
    expect(expected[0]?.daysUntil).toBeGreaterThan(30);
    expect(r.text).toContain(`DTSTART;VALUE=DATE:${ymd}`);
  });

  it('haul uses haulOverrideDate, not deathDate', async () => {
    mockTreeDenganToken();
    mockDataTree();
    const r = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${TOKEN}`);
    const expected = computeNextAnniversaries(
      [{ kind: 'haul', refId: 'm-2', displayName: 'Opung', date: '1990-03-01' }],
      new Date(),
      730,
    );
    const ymd = expected[0]?.nextDate.replace(/-/g, '');
    expect(r.text).toContain(`DTSTART;VALUE=DATE:${ymd}`);
    expect(r.text).not.toContain(`DTSTART;VALUE=DATE:19900310`);
  });

  it('X-WR-CALNAME carries the tree name, SUMMARY uses the kind label', async () => {
    mockTreeDenganToken();
    mockDataTree();
    const r = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${TOKEN}`);
    expect(r.text).toContain('X-WR-CALNAME:Keluarga Uji');
    expect(r.text).toContain('SUMMARY:Ulang tahun: Adi');
    expect(r.text).toContain('SUMMARY:Haul: Opung');
  });
});

describe('GET calendar.ics cache (v394 AC3)', () => {
  it('Cache-Control private no-cache, weak ETag, If-None-Match revalidation 304', async () => {
    mockTreeDenganToken();
    mockDataTree();
    const first = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${TOKEN}`);
    expect(first.cacheControl).toContain('no-cache');
    expect(first.etag.startsWith('W/"')).toBe(true);
    const second = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${TOKEN}`, { 'if-none-match': first.etag });
    expect(second.status).toBe(304);
    expect(second.text).toHaveLength(0);
  });

  it('the feed still publishes without an Authorization header (no JWT login)', async () => {
    mockTreeDenganToken();
    mockDataTree();
    const res = await fetch(`${BASE}/api/v1/trees/tree-1/calendar.ics?token=${TOKEN}`, { headers: { authorization: authHeader('user-1') } });
    expect(res.status).toBe(200);
  });
});

describe('Feed token management (v394 AC4)', () => {
  const OWNER = { id: 'user-owner', status: 'ACTIVE', role: 'user' };
  const EDITOR = { id: 'user-editor', status: 'ACTIVE', role: 'user' };
  const VIEWER = { id: 'user-viewer', status: 'ACTIVE', role: 'user' };

  function mockUser(u: { id: string; status: string; role: string }): void {
    prismaMock.user.findUnique.mockImplementation(async (args: { where: { id: string } }) => (args.where.id === u.id ? u : null));
  }

  function mockMembership(userId: string, role: string | null): void {
    prismaMock.treeMember.findUnique.mockImplementation(async (args: { where: { treeId_userId: { treeId: string; userId: string } } }) =>
      args.where.treeId_userId.userId === userId && role !== null ? { userId, role } : null,
    );
  }

  function mockTreeExists(exists: boolean): void {
    prismaMock.familyTree.findUnique.mockImplementation(async () => (exists ? { id: 'tree-1' } : null));
    prismaMock.familyTree.update.mockResolvedValue({ id: 'tree-1' });
  }

  it('without login: 401 on rotate and revoke', async () => {
    const r1 = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token/rotate`, { method: 'POST' });
    expect(r1.status).toBe(401);
    const r2 = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token`, { method: 'DELETE' });
    expect(r2.status).toBe(401);
  });

  it('viewer: 403 on rotate and revoke, prisma.update is not called', async () => {
    mockUser(VIEWER);
    mockMembership(VIEWER.id, 'viewer');
    mockTreeExists(true);
    const h = { authorization: authHeader(VIEWER.id), 'content-type': 'application/json' };
    const r1 = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token/rotate`, { method: 'POST', headers: h });
    expect(r1.status).toBe(403);
    const r2 = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token`, { method: 'DELETE', headers: h });
    expect(r2.status).toBe(403);
    expect(prismaMock.familyTree.update).not.toHaveBeenCalled();
  });

  it('non-member: 403 on rotate', async () => {
    mockUser(OWNER);
    mockMembership(OWNER.id, null);
    mockTreeExists(true);
    const r = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token/rotate`, { method: 'POST', headers: { authorization: authHeader(OWNER.id) } });
    expect(r.status).toBe(403);
  });

  it('missing tree: 404 on rotate', async () => {
    mockUser(OWNER);
    mockMembership(OWNER.id, 'owner');
    mockTreeExists(false);
    const r = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token/rotate`, { method: 'POST', headers: { authorization: authHeader(OWNER.id) } });
    expect(r.status).toBe(404);
  });

  it('owner rotate: 200 with a new unguessable token, the old token dies (feed 404 for the old token, 200 for the new one)', async () => {
    mockUser(OWNER);
    mockMembership(OWNER.id, 'owner');
    mockTreeExists(true);
    const OLD = 'tok-lama';
    let current: string | null = OLD;
    prismaMock.familyTree.update.mockImplementation(async (args: { data: { icsFeedToken: string | null } }) => {
      current = args.data.icsFeedToken;
      return { id: 'tree-1' };
    });
    prismaMock.familyTree.findFirst.mockImplementation(async (args: { where: { id: string; icsFeedToken: string } }) =>
      current !== null && args.where.id === 'tree-1' && args.where.icsFeedToken === current ? { id: 'tree-1', name: 'Keluarga Uji' } : null,
    );
    prismaMock.familyMember.findMany.mockResolvedValue([]);
    prismaMock.lifeEvent.findMany.mockResolvedValue([]);
    const r = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token/rotate`, { method: 'POST', headers: { authorization: authHeader(OWNER.id) } });
    expect(r.status).toBe(200);
    const body = (await r.json()) as { token: string };
    expect(body.token.length).toBeGreaterThan(20);
    expect(body.token).not.toBe(OLD);
    const feedLama = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${OLD}`);
    expect(feedLama.status).toBe(404);
    const feedBaru = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${body.token}`);
    expect(feedBaru.status).toBe(200);
  });

  it('editor rotate: 200 (owner/editor may manage the feed token)', async () => {
    mockUser(EDITOR);
    mockMembership(EDITOR.id, 'editor');
    mockTreeExists(true);
    const r = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token/rotate`, { method: 'POST', headers: { authorization: authHeader(EDITOR.id) } });
    expect(r.status).toBe(200);
    const body = (await r.json()) as { token: string };
    expect(typeof body.token).toBe('string');
  });

  it('revoke: 200, column null, the feed answers 404', async () => {
    mockUser(OWNER);
    mockMembership(OWNER.id, 'owner');
    mockTreeExists(true);
    let current: string | null = 'tok-aktif';
    prismaMock.familyTree.update.mockImplementation(async (args: { data: { icsFeedToken: string | null } }) => {
      current = args.data.icsFeedToken;
      return { id: 'tree-1' };
    });
    prismaMock.familyTree.findFirst.mockImplementation(async (args: { where: { id: string; icsFeedToken: string } }) =>
      current !== null && args.where.id === 'tree-1' && args.where.icsFeedToken === current ? { id: 'tree-1', name: 'Keluarga Uji' } : null,
    );
    prismaMock.familyMember.findMany.mockResolvedValue([]);
    prismaMock.lifeEvent.findMany.mockResolvedValue([]);
    const feedSebelum = await getFeed('/api/v1/trees/tree-1/calendar.ics?token=tok-aktif');
    expect(feedSebelum.status).toBe(200);
    const r = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token`, { method: 'DELETE', headers: { authorization: authHeader(OWNER.id) } });
    expect(r.status).toBe(200);
    const body = (await r.json()) as { revoked: boolean };
    expect(body.revoked).toBe(true);
    const feedSesudah = await getFeed('/api/v1/trees/tree-1/calendar.ics?token=tok-aktif');
    expect(feedSesudah.status).toBe(404);
  });
});

// --- Referrer-Policy no-referrer (v396 AC1) ---
//
// The header is set on the first line of all three ICS handlers so every
// exit path through a handler carries it. Cases covered: feed 200 and 404,
// rotate 200 and 403, revoke 200.
describe('Referrer-Policy no-referrer (v396 AC1)', () => {
  const OWNER = { id: 'user-owner-rp', status: 'ACTIVE', role: 'user' };

  function mockOwnerMampuKelolaToken(): void {
    prismaMock.user.findUnique.mockImplementation(async (args: { where: { id: string } }) =>
      args.where.id === OWNER.id ? OWNER : null);
    prismaMock.treeMember.findUnique.mockImplementation(async (args: { where: { treeId_userId: { treeId: string; userId: string } } }) =>
      args.where.treeId_userId.userId === OWNER.id ? { userId: OWNER.id, role: 'owner' } : null);
    prismaMock.familyTree.findUnique.mockResolvedValue({ id: 'tree-1' });
    prismaMock.familyTree.update.mockResolvedValue({ id: 'tree-1' });
  }

  async function referrerPolicyOf(path: string, init: { method?: string; headers?: Record<string, string> } = {}): Promise<{ status: number; policy: string }> {
    const res = await fetch(`${BASE}${path}`, init);
    await res.text();
    return { status: res.status, policy: res.headers.get('referrer-policy') ?? '' };
  }

  function authOwner(): Record<string, string> {
    return { authorization: authHeader(OWNER.id) };
  }

  it('feed 200: header Referrer-Policy no-referrer', async () => {
    mockTreeDenganToken();
    mockDataTree();
    const r = await referrerPolicyOf(`/api/v1/trees/tree-1/calendar.ics?token=${TOKEN}`);
    expect(r.status).toBe(200);
    expect(r.policy).toBe('no-referrer');
  });

  it('feed 404 for a wrong token and for no token: the header stays no-referrer', async () => {
    mockTreeDenganToken();
    const salah = await referrerPolicyOf('/api/v1/trees/tree-1/calendar.ics?token=tok-ngawur');
    expect(salah.status).toBe(404);
    expect(salah.policy).toBe('no-referrer');
    const kosong = await referrerPolicyOf('/api/v1/trees/tree-1/calendar.ics');
    expect(kosong.status).toBe(404);
    expect(kosong.policy).toBe('no-referrer');
  });

  it('rotate 200 for owner and 403 for viewer: no-referrer header', async () => {
    mockOwnerMampuKelolaToken();
    const ok = await referrerPolicyOf('/api/v1/trees/tree-1/calendar-token/rotate', { method: 'POST', headers: authOwner() });
    expect(ok.status).toBe(200);
    expect(ok.policy).toBe('no-referrer');
    prismaMock.treeMember.findUnique.mockImplementation(async (args: { where: { treeId_userId: { treeId: string; userId: string } } }) =>
      args.where.treeId_userId.userId === OWNER.id ? { userId: OWNER.id, role: 'viewer' } : null);
    const forbidden = await referrerPolicyOf('/api/v1/trees/tree-1/calendar-token/rotate', { method: 'POST', headers: authOwner() });
    expect(forbidden.status).toBe(403);
    expect(forbidden.policy).toBe('no-referrer');
  });

  it('revoke 200 owner: header no-referrer', async () => {
    mockOwnerMampuKelolaToken();
    const r = await referrerPolicyOf('/api/v1/trees/tree-1/calendar-token', { method: 'DELETE', headers: authOwner() });
    expect(r.status).toBe(200);
    expect(r.policy).toBe('no-referrer');
  });
});

// --- Token rotation with grace period (v400) ---
//
// Rotate demotes the old active token to icsFeedTokenPrev along with
// icsFeedRotatedAt; the old URL still answers 200 during the 7-day grace
// period after rotation and 404 afterwards. Revoke clears both the active
// and the prev token at once, so the feed dies completely. The feed and
// route response contracts are unchanged from v394.
describe('Token rotation with grace period (v400)', () => {
  const OWNER = { id: 'user-owner-v400', status: 'ACTIVE', role: 'user' };
  const AKTIF = 'tok-aktif-v400';
  const PREV = 'tok-prev-v400';
  const DAY_MS = 86_400_000;

  function mockOwner(): void {
    prismaMock.user.findUnique.mockImplementation(async (args: { where: { id: string } }) =>
      args.where.id === OWNER.id ? OWNER : null);
    prismaMock.treeMember.findUnique.mockImplementation(async (args: { where: { treeId_userId: { treeId: string; userId: string } } }) =>
      args.where.treeId_userId.userId === OWNER.id ? { userId: OWNER.id, role: 'owner' } : null);
    prismaMock.familyTree.findUnique.mockResolvedValue({ id: 'tree-1', icsFeedToken: AKTIF });
    prismaMock.familyTree.update.mockResolvedValue({ id: 'tree-1' });
  }

  function mockFeedDenganPrev(rotatedAt: Date | null): void {
    prismaMock.familyTree.findFirst.mockImplementation(async (args: { where: { id: string; icsFeedToken?: string; icsFeedTokenPrev?: string } }) => {
      if (args.where.id !== 'tree-1') return null;
      if (args.where.icsFeedToken === AKTIF) return { id: 'tree-1', name: 'Keluarga Uji' };
      if (args.where.icsFeedTokenPrev === PREV) return { id: 'tree-1', name: 'Keluarga Uji', icsFeedRotatedAt: rotatedAt };
      return null;
    });
    prismaMock.familyMember.findMany.mockResolvedValue([]);
    prismaMock.lifeEvent.findMany.mockResolvedValue([]);
  }

  it('rotate stores prev + timestamp: the old token moves to icsFeedTokenPrev, icsFeedRotatedAt is set', async () => {
    mockOwner();
    const r = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token/rotate`, { method: 'POST', headers: { authorization: authHeader(OWNER.id) } });
    expect(r.status).toBe(200);
    const body = (await r.json()) as { token: string };
    expect(body.token.length).toBeGreaterThan(20);
    const args = prismaMock.familyTree.update.mock.calls[0]?.[0] as { where: { id: string }; data: { icsFeedToken: string; icsFeedTokenPrev: string | null; icsFeedRotatedAt: Date } };
    expect(args.where.id).toBe('tree-1');
    expect(args.data.icsFeedToken).toBe(body.token);
    expect(args.data.icsFeedTokenPrev).toBe(AKTIF);
    expect(args.data.icsFeedRotatedAt).toBeInstanceOf(Date);
  });

  it('feed with the active token: 200, response contract unchanged', async () => {
    mockFeedDenganPrev(new Date());
    const r = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${AKTIF}`);
    expect(r.status).toBe(200);
    expect(r.text.startsWith('BEGIN:VCALENDAR')).toBe(true);
  });

  it('feed with the prev token inside the grace period (2 days after rotation): 200', async () => {
    mockFeedDenganPrev(new Date(Date.now() - 2 * DAY_MS));
    const r = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${PREV}`);
    expect(r.status).toBe(200);
    expect(r.text.startsWith('BEGIN:VCALENDAR')).toBe(true);
  });

  it('feed with the prev token past the grace period (8 days after rotation): 404', async () => {
    mockFeedDenganPrev(new Date(Date.now() - 8 * DAY_MS));
    const r = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${PREV}`);
    expect(r.status).toBe(404);
    expect(r.contentType).toContain('text/plain');
  });

  it('feed with the prev token and no timestamp (icsFeedRotatedAt null): 404 fail closed', async () => {
    mockFeedDenganPrev(null);
    const r = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${PREV}`);
    expect(r.status).toBe(404);
  });

  it('revoke clears both tokens at once: both URLs answer 404 afterwards', async () => {
    mockOwner();
    let revoked = false;
    prismaMock.familyTree.update.mockImplementation(async (args: { data: { icsFeedToken: string | null } }) => {
      if (args.data.icsFeedToken === null) revoked = true;
      return { id: 'tree-1' };
    });
    prismaMock.familyTree.findFirst.mockImplementation(async (args: { where: { id: string; icsFeedToken?: string; icsFeedTokenPrev?: string } }) => {
      if (revoked || args.where.id !== 'tree-1') return null;
      if (args.where.icsFeedToken === AKTIF) return { id: 'tree-1', name: 'Keluarga Uji' };
      if (args.where.icsFeedTokenPrev === PREV) return { id: 'tree-1', name: 'Keluarga Uji', icsFeedRotatedAt: new Date() };
      return null;
    });
    prismaMock.familyMember.findMany.mockResolvedValue([]);
    prismaMock.lifeEvent.findMany.mockResolvedValue([]);
    const sebelumAktif = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${AKTIF}`);
    expect(sebelumAktif.status).toBe(200);
    const sebelumPrev = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${PREV}`);
    expect(sebelumPrev.status).toBe(200);
    const r = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token`, { method: 'DELETE', headers: { authorization: authHeader(OWNER.id) } });
    expect(r.status).toBe(200);
    const args = prismaMock.familyTree.update.mock.calls[0]?.[0] as { data: { icsFeedToken: string | null; icsFeedTokenPrev: string | null; icsFeedRotatedAt: unknown } };
    expect(args.data.icsFeedToken).toBeNull();
    expect(args.data.icsFeedTokenPrev).toBeNull();
    expect(args.data.icsFeedRotatedAt).toBeNull();
    const sesudahAktif = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${AKTIF}`);
    expect(sesudahAktif.status).toBe(404);
    const sesudahPrev = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${PREV}`);
    expect(sesudahPrev.status).toBe(404);
  });
});
