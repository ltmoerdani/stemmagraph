/**
 * Test dedikasi v394 AC3: feed ICS GET /api/v1/trees/:treeId/calendar.ics.
 *
 * Cakupan:
 * (a) auth token: tanpa token 404, token kosong 404, token salah 404
 *     (bukan 401), token benar 200 text/calendar.
 * (b) kontrak token milik tree: query prisma by treeId + icsFeedToken.
 * (c) isi feed: VCALENDAR, VEVENT per kind, horizon dua tahun (event
 *     ~207 hari di depan masuk, bukan window 30 hari), prioritas
 *     haulOverrideDate, X-WR-CALNAME nama tree.
 * (d) cache: Cache-Control private no-cache, ETag weak, 304 revalidasi.
 *
 * Pola persis src/server/haul-override-api.test.ts (v393): prisma
 * di-mock penuh lewat vi.hoisted, server express asli dilisten di port
 * ephemeral lalu diakses via fetch native. Port dasar 38400 supaya tidak
 * berbenturan dengan file test server lain saat paralel.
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
      if (Date.now() > deadline) throw new Error('server test tidak siap dalam 8 detik');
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
  it('tanpa query token: 404 text/plain, tanpa menyentuh prisma', async () => {
    const r = await getFeed('/api/v1/trees/tree-1/calendar.ics');
    expect(r.status).toBe(404);
    expect(r.contentType).toContain('text/plain');
    expect(prismaMock.familyTree.findFirst).not.toHaveBeenCalled();
  });

  it('token kosong: 404', async () => {
    const r = await getFeed('/api/v1/trees/tree-1/calendar.ics?token=');
    expect(r.status).toBe(404);
    expect(prismaMock.familyTree.findFirst).not.toHaveBeenCalled();
  });

  it('token salah: 404 bukan 401', async () => {
    mockTreeDenganToken();
    const r = await getFeed('/api/v1/trees/tree-1/calendar.ics?token=tok-ngawur');
    expect(r.status).toBe(404);
    expect(r.contentType).toContain('text/plain');
  });

  it('tree tanpa feed aktif (token null): 404', async () => {
    prismaMock.familyTree.findFirst.mockResolvedValue(null);
    const r = await getFeed('/api/v1/trees/tree-1/calendar.ics?token=apa-saja');
    expect(r.status).toBe(404);
  });

  it('token benar: 200 text/calendar charset utf-8, body VCALENDAR', async () => {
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

  it('kontrak token milik tree: query by treeId dan icsFeedToken bersama', async () => {
    mockTreeDenganToken();
    mockDataTree();
    await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${TOKEN}`);
    expect(prismaMock.familyTree.findFirst).toHaveBeenCalledTimes(1);
    const args = prismaMock.familyTree.findFirst.mock.calls[0]?.[0] as { where: { id: string; icsFeedToken: string } };
    expect(args.where.id).toBe('tree-1');
    expect(args.where.icsFeedToken).toBe(TOKEN);
  });

  it('kontrak lintas tree: token benar tapi treeId beda tetap 404', async () => {
    mockTreeDenganToken();
    const r = await getFeed(`/api/v1/trees/tree-lain/calendar.ics?token=${TOKEN}`);
    expect(r.status).toBe(404);
  });
});

describe('GET calendar.ics isi feed (v394 AC3)', () => {
  it('horizon dua tahun: event 207 hari di depan masuk feed (bukan window 30 hari)', async () => {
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

  it('haul memakai haulOverrideDate, bukan deathDate', async () => {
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

  it('X-WR-CALNAME memuat nama tree, SUMMARY memakai label kind', async () => {
    mockTreeDenganToken();
    mockDataTree();
    const r = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${TOKEN}`);
    expect(r.text).toContain('X-WR-CALNAME:Keluarga Uji');
    expect(r.text).toContain('SUMMARY:Ulang tahun: Adi');
    expect(r.text).toContain('SUMMARY:Haul: Opung');
  });
});

describe('GET calendar.ics cache (v394 AC3)', () => {
  it('Cache-Control private no-cache, ETag weak, revalidasi If-None-Match 304', async () => {
    mockTreeDenganToken();
    mockDataTree();
    const first = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${TOKEN}`);
    expect(first.cacheControl).toContain('no-cache');
    expect(first.etag.startsWith('W/"')).toBe(true);
    const second = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${TOKEN}`, { 'if-none-match': first.etag });
    expect(second.status).toBe(304);
    expect(second.text).toHaveLength(0);
  });

  it('feed tetap terbit tanpa header Authorization (tanpa login JWT)', async () => {
    mockTreeDenganToken();
    mockDataTree();
    const res = await fetch(`${BASE}/api/v1/trees/tree-1/calendar.ics?token=${TOKEN}`, { headers: { authorization: authHeader('user-1') } });
    expect(res.status).toBe(200);
  });
});

describe('Manajemen token feed (v394 AC4)', () => {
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

  it('tanpa login: 401 di rotate dan revoke', async () => {
    const r1 = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token/rotate`, { method: 'POST' });
    expect(r1.status).toBe(401);
    const r2 = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token`, { method: 'DELETE' });
    expect(r2.status).toBe(401);
  });

  it('viewer: 403 di rotate dan revoke, prisma.update tidak dipanggil', async () => {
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

  it('non-anggota: 403 di rotate', async () => {
    mockUser(OWNER);
    mockMembership(OWNER.id, null);
    mockTreeExists(true);
    const r = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token/rotate`, { method: 'POST', headers: { authorization: authHeader(OWNER.id) } });
    expect(r.status).toBe(403);
  });

  it('tree tidak ada: 404 di rotate', async () => {
    mockUser(OWNER);
    mockMembership(OWNER.id, 'owner');
    mockTreeExists(false);
    const r = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token/rotate`, { method: 'POST', headers: { authorization: authHeader(OWNER.id) } });
    expect(r.status).toBe(404);
  });

  it('owner rotate: 200 token baru unguessable, token lama mati (feed 404 token lama, 200 token baru)', async () => {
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

  it('editor rotate: 200 (owner/editor boleh mengelola token feed)', async () => {
    mockUser(EDITOR);
    mockMembership(EDITOR.id, 'editor');
    mockTreeExists(true);
    const r = await fetch(`${BASE}/api/v1/trees/tree-1/calendar-token/rotate`, { method: 'POST', headers: { authorization: authHeader(EDITOR.id) } });
    expect(r.status).toBe(200);
    const body = (await r.json()) as { token: string };
    expect(typeof body.token).toBe('string');
  });

  it('revoke: 200, kolom null, feed menjawab 404', async () => {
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
// Header diset baris pertama di ketiga handler ICS sehingga semua exit
// path yang lewat handler membawa header. Kasus diuji: feed 200 dan 404,
// rotate 200 dan 403, revoke 200.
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

  it('feed 404 token salah dan tanpa token: header tetap no-referrer', async () => {
    mockTreeDenganToken();
    const salah = await referrerPolicyOf('/api/v1/trees/tree-1/calendar.ics?token=tok-ngawur');
    expect(salah.status).toBe(404);
    expect(salah.policy).toBe('no-referrer');
    const kosong = await referrerPolicyOf('/api/v1/trees/tree-1/calendar.ics');
    expect(kosong.status).toBe(404);
    expect(kosong.policy).toBe('no-referrer');
  });

  it('rotate 200 owner dan 403 viewer: header no-referrer', async () => {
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

// --- Rotasi token dengan grace period (v400) ---
//
// Rotate menurunkan token aktif lama ke icsFeedTokenPrev beserta
// icsFeedRotatedAt; URL lama masih 200 selama grace 7 hari sejak
// rotasi, sesudahnya 404. Revoke membersihkan token aktif DAN prev
// sekaligus sehingga feed mati total. Kontrak respons feed dan route
// tidak berubah dari v394.
describe('Rotasi token dengan grace period (v400)', () => {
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

  it('rotate menyimpan prev + timestamp: token lama turun ke icsFeedTokenPrev, icsFeedRotatedAt terisi', async () => {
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

  it('feed token aktif: 200, kontrak respons tidak berubah', async () => {
    mockFeedDenganPrev(new Date());
    const r = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${AKTIF}`);
    expect(r.status).toBe(200);
    expect(r.text.startsWith('BEGIN:VCALENDAR')).toBe(true);
  });

  it('feed token prev dalam grace (2 hari sejak rotasi): 200', async () => {
    mockFeedDenganPrev(new Date(Date.now() - 2 * DAY_MS));
    const r = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${PREV}`);
    expect(r.status).toBe(200);
    expect(r.text.startsWith('BEGIN:VCALENDAR')).toBe(true);
  });

  it('feed token prev lewat grace (8 hari sejak rotasi): 404', async () => {
    mockFeedDenganPrev(new Date(Date.now() - 8 * DAY_MS));
    const r = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${PREV}`);
    expect(r.status).toBe(404);
    expect(r.contentType).toContain('text/plain');
  });

  it('feed token prev tanpa timestamp (icsFeedRotatedAt null): 404 fail closed', async () => {
    mockFeedDenganPrev(null);
    const r = await getFeed(`/api/v1/trees/tree-1/calendar.ics?token=${PREV}`);
    expect(r.status).toBe(404);
  });

  it('revoke membersihkan kedua token sekaligus: kedua URL 404 setelahnya', async () => {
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
