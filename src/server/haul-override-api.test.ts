/**
 * Dedicated v393 AC6 tests: manual haul override.
 *
 * Coverage:
 * (a) PUT /api/v1/members/:id with haulOverrideDate: a valid format 200,
 *     a wrong format 422 INVALID_HAUL_DATE, a non-calendar date 422, an
 *     empty string clears the override, setting one on a living member 422
 *     HAUL_OVERRIDE_ON_LIVING.
 * (b) GET /api/v1/trees/:treeId/reminders/upcoming includes haul-kind
 *     items carrying the effective override date (falls back to deathDate
 *     when empty).
 *
 * Mirrors src/server/merge-approval-api.test.ts (v392): prisma is fully
 * mocked via vi.hoisted, the real express server listens on an ephemeral
 * port and is reached through native fetch. Port shifted to 37900 so four
 * parallel server test files do not collide.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  familyTree: { findUnique: vi.fn() },
  treeMember: { findUnique: vi.fn() },
  familyMember: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
  lifeEvent: { findMany: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock('../../server/db', () => ({ prisma: prismaMock }));

const JWT_SECRET = 'dev-only-insecure-secret-change-me';

function authHeader(userId: string): string {
  return `Bearer ${jwt.sign({ sub: userId }, JWT_SECRET)}`;
}

const USER_1 = { id: 'user-1', email: 'u1@example.test', status: 'active', role: 'member' };
const TREE = { id: 'tree-1' };

function memberBaru(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'm-1',
    treeId: 'tree-1',
    name: 'Adi',
    isAlive: false,
    deathDate: '2020-05-10',
    haulOverrideDate: null,
    ...overrides,
  };
}

let BASE = '';
let serverHandle: import('node:http').Server | undefined;

interface ApiResult {
  status: number;
  body: Record<string, unknown>;
}

async function call(method: string, path: string, body?: unknown, withAuth = true): Promise<ApiResult> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(withAuth ? { authorization: authHeader('user-1') } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  return {
    status: res.status,
    body: text.length === 0 ? {} : (JSON.parse(text) as Record<string, unknown>),
  };
}

/** Passing guard: the tree exists and the caller is an editor. */
function mockGuardEditor(): void {
  prismaMock.user.findUnique.mockResolvedValue(USER_1);
  prismaMock.familyTree.findUnique.mockResolvedValue(TREE);
  prismaMock.treeMember.findUnique.mockResolvedValue({ id: 'tm-1', userId: 'user-1', treeId: 'tree-1', role: 'editor' });
}

beforeEach(() => {
  vi.clearAllMocks();
});

beforeAll(async () => {
  const port = 37900 + (process.pid % 600);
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

describe('PUT members haulOverrideDate validation (v393)', () => {
  it('valid format on a deceased member: 200, the update carries the override, the formatMember response includes it', async () => {
    mockGuardEditor();
    prismaMock.familyMember.findUnique.mockResolvedValue(memberBaru());
    prismaMock.familyMember.update.mockImplementation(async (args: { data: Record<string, unknown> }) => ({
      ...memberBaru(),
      ...args.data,
    }));
    const r = await call('PUT', '/api/v1/members/m-1', { haulOverrideDate: '2026-11-15' });
    expect(r.status).toBe(200);
    expect(prismaMock.familyMember.update).toHaveBeenCalledTimes(1);
    const args = prismaMock.familyMember.update.mock.calls[0]?.[0] as { data: { haulOverrideDate: string } };
    expect(args.data.haulOverrideDate).toBe('2026-11-15');
    expect(r.body['haulOverrideDate']).toBe('2026-11-15');
  });

  it('wrong format (not YYYY-MM-DD): 422 INVALID_HAUL_DATE without an update', async () => {
    mockGuardEditor();
    prismaMock.familyMember.findUnique.mockResolvedValue(memberBaru());
    const r = await call('PUT', '/api/v1/members/m-1', { haulOverrideDate: '15/11/2026' });
    expect(r.status).toBe(422);
    expect(r.body['code']).toBe('INVALID_HAUL_DATE');
    expect(prismaMock.familyMember.update).not.toHaveBeenCalled();
  });

  it('non-calendar date (2026-02-30): 422 INVALID_HAUL_DATE without an update', async () => {
    mockGuardEditor();
    prismaMock.familyMember.findUnique.mockResolvedValue(memberBaru());
    const r = await call('PUT', '/api/v1/members/m-1', { haulOverrideDate: '2026-02-30' });
    expect(r.status).toBe(422);
    expect(r.body['code']).toBe('INVALID_HAUL_DATE');
    expect(prismaMock.familyMember.update).not.toHaveBeenCalled();
  });

  it('29 Feb is only valid in a leap year (2026-02-29 rejected, 2028-02-29 accepted)', async () => {
    mockGuardEditor();
    prismaMock.familyMember.findUnique.mockResolvedValue(memberBaru());
    const ditolak = await call('PUT', '/api/v1/members/m-1', { haulOverrideDate: '2026-02-29' });
    expect(ditolak.status).toBe(422);
    expect(ditolak.body['code']).toBe('INVALID_HAUL_DATE');
    prismaMock.familyMember.update.mockImplementation(async (args: { data: Record<string, unknown> }) => ({
      ...memberBaru(),
      ...args.data,
    }));
    const diterima = await call('PUT', '/api/v1/members/m-1', { haulOverrideDate: '2028-02-29' });
    expect(diterima.status).toBe(200);
  });

  it('an empty string clears the override (the update carries an empty haulOverrideDate)', async () => {
    mockGuardEditor();
    prismaMock.familyMember.findUnique.mockResolvedValue(memberBaru({ haulOverrideDate: '2026-11-15' }));
    prismaMock.familyMember.update.mockImplementation(async (args: { data: Record<string, unknown> }) => ({
      ...memberBaru(),
      ...args.data,
    }));
    const r = await call('PUT', '/api/v1/members/m-1', { haulOverrideDate: '' });
    expect(r.status).toBe(200);
    const args = prismaMock.familyMember.update.mock.calls[0]?.[0] as { data: { haulOverrideDate: string } };
    expect(args.data.haulOverrideDate).toBe('');
  });

  it('setting one on a living member: 422 HAUL_OVERRIDE_ON_LIVING without an update', async () => {
    mockGuardEditor();
    prismaMock.familyMember.findUnique.mockResolvedValue(memberBaru({ isAlive: true, deathDate: null }));
    const r = await call('PUT', '/api/v1/members/m-1', { haulOverrideDate: '2026-11-15' });
    expect(r.status).toBe(422);
    expect(r.body['code']).toBe('HAUL_OVERRIDE_ON_LIVING');
    expect(prismaMock.familyMember.update).not.toHaveBeenCalled();
  });

  it('no haulOverrideDate key in the body: validation is skipped, the update is still allowed', async () => {
    mockGuardEditor();
    prismaMock.familyMember.findUnique.mockResolvedValue(memberBaru());
    prismaMock.familyMember.update.mockImplementation(async (args: { data: Record<string, unknown> }) => ({
      ...memberBaru(),
      ...args.data,
    }));
    const r = await call('PUT', '/api/v1/members/m-1', { name: 'Adi Sitorus' });
    expect(r.status).toBe(200);
    expect(prismaMock.familyMember.update).toHaveBeenCalledTimes(1);
  });
});

describe('GET reminders/upcoming includes haul (v393)', () => {
  // Reference dates are computed relative to "today" so these cases never
  // go stale (the old version used 2026-11-15 and broke once that date
  // passed and the haul moved to the following year).
  const isoDateOffsetFromToday = (days: number): string => {
    const now = new Date();
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days));
    return d.toISOString().slice(0, 10);
  };

  it('a deceased member with an override appears with the override date, not deathDate', async () => {
    mockGuardEditor();
    const haulDate = isoDateOffsetFromToday(5);
    prismaMock.familyMember.findMany.mockImplementation(async (args: { where: { isAlive?: boolean } }) => {
      if (args.where.isAlive === true) {
        return [{ id: 'm-hidup', name: 'Budi', birthDate: isoDateOffsetFromToday(3) }];
      }
      return [{ id: 'm-1', name: 'Adi', deathDate: '2020-05-10', haulOverrideDate: haulDate }];
    });
    prismaMock.lifeEvent.findMany.mockResolvedValue([]);
    const r = await call('GET', '/api/v1/trees/tree-1/reminders/upcoming');
    expect(r.status).toBe(200);
    const items = r.body as unknown as { kind: string; refId: string; date: string }[];
    const haul = items.find((i) => i.kind === 'haul');
    expect(haul).toBeTruthy();
    expect(haul?.refId).toBe('m-1');
    expect(haul?.date).toBe(haulDate);
  });

  it('empty override: the haul lands on the effective deathDate fallback', async () => {
    mockGuardEditor();
    // The next haul anniversary is 10 days from now; deathDate uses the same
    // month-day so nextDate equals that date.
    const nextOccurrence = isoDateOffsetFromToday(10);
    const deathDate = `2020-${nextOccurrence.slice(5)}`;
    prismaMock.familyMember.findMany.mockImplementation(async (args: { where: { isAlive?: boolean } }) => {
      if (args.where.isAlive === true) return [];
      return [{ id: 'm-2', name: 'Citra', deathDate, haulOverrideDate: null }];
    });
    prismaMock.lifeEvent.findMany.mockResolvedValue([]);
    const r = await call('GET', '/api/v1/trees/tree-1/reminders/upcoming?days=60');
    expect(r.status).toBe(200);
    const items = r.body as unknown as { kind: string; refId: string; date: string; nextDate: string }[];
    const haul = items.find((i) => i.kind === 'haul');
    expect(haul).toBeTruthy();
    expect(haul?.date).toBe(deathDate);
    expect(haul?.nextDate).toBe(nextOccurrence);
  });
});
