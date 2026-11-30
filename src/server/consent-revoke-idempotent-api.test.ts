/**
 * Dedicated v424 phase 2a AC2 + AC3 tests: idempotent consent withdrawal
 * semantics on POST /api/v1/members/:memberId/consent and the self path.
 *
 * Contract: a POST revoke against a state with no active grant (never
 * granted OR already revoked) = 200 success with the full response shape
 * (record, granted, privacyStatus), WITHOUT a new ledger row and WITHOUT
 * changing privacyStatus (ADR 0015, GDPR Art 7, RFC 9110 9.2.2).
 *
 * Mirrors consent-self-read-api.test.ts (v409): prisma is fully mocked via
 * vi.hoisted, the real express server listens on an ephemeral port, with the
 * dev JWT secret and native fetch. AC3 contract: toStrictEqual,
 * structuredClone, deepFreeze.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  familyMember: { findUnique: vi.fn(), update: vi.fn() },
  familyTree: { findUnique: vi.fn() },
  treeMember: { findUnique: vi.fn(), findMany: vi.fn() },
  consentRecord: { findMany: vi.fn(), create: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock('../../server/db', () => ({ prisma: prismaMock }));

const JWT_SECRET = 'dev-only-insecure-secret-change-me';

const USER_ID = 'u-owner';
const TREE_ID = 'tree-1';
const MEMBER_ID = 'm-consent';

function authHeader(): string {
  return `Bearer ${jwt.sign({ sub: USER_ID }, JWT_SECRET)}`;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.getOwnPropertyNames(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

interface Res { status: number; json: Record<string, unknown> }
async function postConsent(body: unknown): Promise<Res> {
  const res = await fetch(`${BASE}/api/v1/members/${MEMBER_ID}/consent`, {
    method: 'POST',
    headers: { authorization: authHeader(), 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

let BASE = '';
let serverHandle: import('node:http').Server | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.user.findUnique.mockResolvedValue({ id: USER_ID, email: 'owner@keluarga.id', status: 'active', role: 'owner' });
  prismaMock.treeMember.findUnique.mockResolvedValue(null);
  prismaMock.treeMember.findMany.mockResolvedValue([]);
  prismaMock.familyMember.findUnique.mockResolvedValue({
    id: MEMBER_ID,
    treeId: TREE_ID,
    email: null,
    name: 'Anggota Consent',
    isAlive: true,
    privacyStatus: 'private',
  });
  prismaMock.familyTree.findUnique.mockResolvedValue({
    id: TREE_ID,
    name: 'Pohon Keluarga',
    ownerId: USER_ID,
  });
  prismaMock.consentRecord.findMany.mockResolvedValue([]);
  prismaMock.consentRecord.create.mockResolvedValue({});
  prismaMock.familyMember.update.mockResolvedValue({ id: MEMBER_ID, privacyStatus: 'shared' });
});

beforeAll(async () => {
  const port = 39500 + (process.pid % 600);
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
    try { await fetch(`${BASE}/`); break; }
    catch {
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

const GRANT_ROW = {
  id: 'rec-1',
  memberId: MEMBER_ID,
  action: 'grant',
  scope: 'share',
  note: null,
  at: new Date('2026-10-01T00:00:00Z'),
};
const REVOKE_ROW = {
  id: 'rec-2',
  memberId: MEMBER_ID,
  action: 'revoke',
  scope: 'share',
  note: null,
  at: new Date('2026-10-02T00:00:00Z'),
};

const EMPTY_PRIVATE = { privacyStatus: 'private' };

const REGRANT_ROW = {
  id: 'rec-3',
  memberId: MEMBER_ID,
  action: 'regrant',
  scope: 'share',
  note: null,
  at: new Date('2026-10-03T00:00:00Z'),
};

describe('GET /api/v1/members/:memberId/consent: status honours revocation (v424 AC2)', () => {
  async function getConsent(): Promise<Res> {
    const res = await fetch(`${BASE}/api/v1/members/${MEMBER_ID}/consent`, {
      headers: { authorization: authHeader() },
    });
    return { status: res.status, json: (await res.json()) as Record<string, unknown> };
  }

  it('granted false after revoke (grant then revoke)', async () => {
    prismaMock.consentRecord.findMany.mockResolvedValue([GRANT_ROW, REVOKE_ROW]);
    const r = await getConsent();
    expect(r.status).toBe(200);
    expect(r.json.granted).toBe(false);
    const records = r.json.records as Array<{ action: string }>;
    expect(records.map((x) => x.action)).toStrictEqual(['grant', 'revoke']);
  });

  it('revoke-then-regrant: granted becomes true again', async () => {
    prismaMock.consentRecord.findMany.mockResolvedValue([GRANT_ROW, REVOKE_ROW, REGRANT_ROW]);
    const r = await getConsent();
    expect(r.status).toBe(200);
    expect(r.json.granted).toBe(true);
    const records = r.json.records as Array<{ action: string }>;
    expect(records.map((x) => x.action)).toStrictEqual(['grant', 'revoke', 'regrant']);
  });

  it('empty ledger: granted false with empty records', async () => {
    prismaMock.consentRecord.findMany.mockResolvedValue([]);
    const r = await getConsent();
    expect(r.status).toBe(200);
    expect(r.json).toStrictEqual({ records: [], granted: false });
  });
});

describe('POST /api/v1/members/:memberId/consent: idempotent no-op revoke (v424 AC2)', () => {
  it('revoke on an empty ledger: 200, record null, granted false, no ledger write and no member update', async () => {
    prismaMock.consentRecord.findMany.mockResolvedValue([]);
    const r = await postConsent({ action: 'revoke', scope: 'share' });
    expect(r.status).toBe(200);
    expect(r.json).toStrictEqual({
      record: null,
      granted: false,
      privacyStatus: 'private',
    });
    expect(prismaMock.consentRecord.create).not.toHaveBeenCalled();
    expect(prismaMock.familyMember.update).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('revoke on an already revoked state (repeat revoke): 200 success with no new ledger row, the last record is kept', async () => {
    prismaMock.consentRecord.findMany.mockResolvedValue([GRANT_ROW, REVOKE_ROW]);
    const r = await postConsent({ action: 'revoke', scope: 'share' });
    expect(r.status).toBe(200);
    expect(r.json).toStrictEqual({
      record: {
        id: 'rec-2',
        memberId: MEMBER_ID,
        action: 'revoke',
        scope: 'share',
        at: '2026-10-02T00:00:00.000Z',
      },
      granted: false,
      privacyStatus: 'private',
    });
    expect(prismaMock.consentRecord.create).not.toHaveBeenCalled();
    expect(prismaMock.familyMember.update).not.toHaveBeenCalled();
  });

  it('two revokes in a row: the first is the normal 201 path, the second a 200 no-op success with no new ledger row', async () => {
    prismaMock.consentRecord.findMany.mockResolvedValue([GRANT_ROW]);
    prismaMock.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        consentRecord: {
          findMany: vi.fn().mockResolvedValue([GRANT_ROW]),
          create: vi.fn().mockResolvedValue({}),
        },
        familyMember: { update: vi.fn().mockResolvedValue({ id: MEMBER_ID, privacyStatus: 'private' }) },
      }),
    );
    const first = await postConsent({ action: 'revoke', scope: 'share' });
    expect(first.status).toBe(201);
    expect(first.json.granted).toBe(false);
    // The state is now revoked: a repeat revoke is an idempotent no-op
    // success with equivalent response semantics (granted false, privacyStatus
    // private) and no new write.
    prismaMock.consentRecord.findMany.mockResolvedValue([GRANT_ROW, REVOKE_ROW]);
    prismaMock.$transaction.mockClear();
    const second = await postConsent({ action: 'revoke', scope: 'share' });
    expect(second.status).toBe(200);
    expect(second.json.granted).toBe(false);
    expect(second.json.privacyStatus).toBe('private');
    expect(prismaMock.consentRecord.create).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('a successful revoke does not change the member privacyStatus (stays at its original private)', async () => {
    prismaMock.consentRecord.findMany.mockResolvedValue([GRANT_ROW, REVOKE_ROW]);
    const r = await postConsent({ action: 'revoke', scope: 'share' });
    expect(r.status).toBe(200);
    expect(r.json.privacyStatus).toBe('private');
    expect(prismaMock.familyMember.update).not.toHaveBeenCalled();
  });

  it('an invalid body on a no-op state is still 400 VALIDATION_ERROR (createRecord validation runs before the no-op check)', async () => {
    prismaMock.consentRecord.findMany.mockResolvedValue([]);
    const r = await postConsent({ action: 'revoke', scope: '   ' });
    expect(r.status).toBe(400);
    expect(r.json.code).toBe('CONSENT_SCOPE_REQUIRED');
    expect(prismaMock.consentRecord.create).not.toHaveBeenCalled();
  });

  it('grant on an empty ledger still takes the normal 201 path: the no-op check does not change the grant action', async () => {
    prismaMock.consentRecord.findMany.mockResolvedValue([]);
    prismaMock.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        consentRecord: { findMany: vi.fn().mockResolvedValue([]), create: vi.fn().mockResolvedValue({}) },
        familyMember: { update: vi.fn().mockResolvedValue(EMPTY_PRIVATE) },
      }),
    );
    const r = await postConsent({ action: 'grant', scope: 'share' });
    expect(r.status).toBe(201);
    expect(r.json.granted).toBe(true);
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
  });
});

describe('frozen contract AC3 (structuredClone plus deepFreeze)', () => {
  it('frozen input ledger: a no-op replay does not mutate rows and the response toStrictEqual matches the full shape', async () => {
    const rows = deepFreeze([
      structuredClone(GRANT_ROW),
      structuredClone(REVOKE_ROW),
    ]);
    const rowsBaseline = structuredClone(rows);
    prismaMock.consentRecord.findMany.mockResolvedValue(rows);
    const r = await postConsent({ action: 'revoke', scope: 'share' });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    expect(prismaMock.consentRecord.findMany).toHaveBeenCalledWith({
      where: { memberId: MEMBER_ID },
      orderBy: { at: 'asc' },
    });
    expect(rows).toStrictEqual(rowsBaseline);
    expect(r.json).toStrictEqual({
      record: {
        id: 'rec-2',
        memberId: MEMBER_ID,
        action: 'revoke',
        scope: 'share',
        at: '2026-10-02T00:00:00.000Z',
      },
      granted: false,
      privacyStatus: 'private',
    });
  });
});

describe('POST /api/v1/members/:memberId/consent/self: idempotent no-op revoke on the self path', () => {
  async function postSelfConsent(body: unknown): Promise<Res> {
    const res = await fetch(`${BASE}/api/v1/members/${MEMBER_ID}/consent/self`, {
      method: 'POST',
      headers: { authorization: authHeader(), 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: res.status, json: (await res.json()) as Record<string, unknown> };
  }

  beforeEach(() => {
    // Self path: the viewer email matches the member email.
    prismaMock.user.findUnique.mockResolvedValue({ id: USER_ID, email: 'self@keluarga.id' });
    prismaMock.familyMember.findUnique.mockResolvedValue({
      id: MEMBER_ID,
      treeId: TREE_ID,
      email: 'self@keluarga.id',
      name: 'Anggota Self',
      isAlive: true,
      privacyStatus: 'private',
    });
  });

  it('self revoke on an empty ledger: 200 record null granted false, no ledger write', async () => {
    prismaMock.consentRecord.findMany.mockResolvedValue([]);
    const r = await postSelfConsent({ action: 'revoke', scope: 'share' });
    expect(r.status).toBe(200);
    expect(r.json).toStrictEqual({
      record: null,
      granted: false,
      privacyStatus: 'private',
    });
    expect(prismaMock.consentRecord.create).not.toHaveBeenCalled();
  });

  it('self repeat revoke on a revoked state: 200 success, semantics identical to the owner path', async () => {
    prismaMock.consentRecord.findMany.mockResolvedValue([GRANT_ROW, REVOKE_ROW]);
    const r = await postSelfConsent({ action: 'revoke', scope: 'share' });
    expect(r.status).toBe(200);
    expect(r.json).toStrictEqual({
      record: {
        id: 'rec-2',
        memberId: MEMBER_ID,
        action: 'revoke',
        scope: 'share',
        at: '2026-10-02T00:00:00.000Z',
      },
      granted: false,
      privacyStatus: 'private',
    });
    expect(prismaMock.consentRecord.create).not.toHaveBeenCalled();
  });
});
