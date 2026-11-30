import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';

// v471: kontrak route PUT places/upsert plus refn pada sources/upsert.
// Harness pola citation-upsert-api.test.ts: server/index.ts di-import utuh,
// prisma di-mock stateful in-memory sehingga idempotensi find-or-create dan
// sifat "hanya isi kolom null" teruji nyata terhadap store, bukan terhadap
// pemanggilan mock.

interface Row {
  id: string;
  [key: string]: unknown;
}

function makePrismaMock() {
  let seq = 0;
  const nextId = (prefix: string) => `${prefix}-${++seq}`;
  const sources = new Map<string, Row>();
  const places = new Map<string, Row>();

  function match(row: Row | undefined, where: Record<string, unknown>): boolean {
    if (!row) return false;
    for (const [key, want] of Object.entries(where)) {
      if (want !== null && typeof want === 'object' && !Array.isArray(want)) {
        if (!match(row[key] as Row | undefined, want as Record<string, unknown>)) return false;
      } else if ((row[key] ?? null) !== want) {
        return false;
      }
    }
    return true;
  }

  function first(store: Map<string, Row>, where: Record<string, unknown>): Row | null {
    for (const row of store.values()) {
      if (match(row, where)) return row;
    }
    return null;
  }

  const prisma = {
    user: { findUnique: vi.fn() },
    familyTree: { findUnique: vi.fn() },
    treeMember: { findUnique: vi.fn() },
    source: {
      findFirst: vi.fn(async (a: { where: Record<string, unknown> }) => first(sources, a.where)),
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        const row: Row = { id: nextId('src'), ...a.data };
        sources.set(row.id, row);
        return row;
      }),
      update: vi.fn(async (a: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = sources.get(a.where.id) as Row;
        Object.assign(row, a.data);
        return row;
      }),
    },
    place: {
      findFirst: vi.fn(async (a: { where: Record<string, unknown> }) => first(places, a.where)),
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        const row: Row = { id: nextId('place'), ...a.data };
        places.set(row.id, row);
        return row;
      }),
      update: vi.fn(async (a: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = places.get(a.where.id) as Row;
        Object.assign(row, a.data);
        return row;
      }),
    },
  };

  return { prisma, sources, places };
}

const stateful = makePrismaMock();
const prismaMock = stateful.prisma;

vi.mock('../../server/db', () => ({ prisma: prismaMock }));

const JWT_SECRET = 'dev-only-insecure-secret-change-me';

function authHeader(userId: string): string {
  return `Bearer ${jwt.sign({ sub: userId }, JWT_SECRET)}`;
}

const USER_1 = { id: 'user-1', email: 'u1@example.test', status: 'active', role: 'member' };

let BASE = '';
let serverHandle: import('node:http').Server | undefined;

interface ApiResult {
  status: number;
  body: Record<string, unknown>;
}

async function call(
  method: string,
  path: string,
  body?: unknown,
  withAuth = true,
): Promise<ApiResult> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    headers: {
      ...(withAuth ? { authorization: authHeader('user-1') } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
  });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    parsed = { raw: text };
  }
  return { status: res.status, body: parsed };
}

function mockGuardOwner(): void {
  prismaMock.user.findUnique.mockResolvedValue(USER_1);
  prismaMock.familyTree.findUnique.mockResolvedValue({ id: 'tree-1' });
  prismaMock.treeMember.findUnique.mockResolvedValue({
    id: 'tm-1',
    userId: 'user-1',
    treeId: 'tree-1',
    role: 'owner',
  });
}

function resetStores(): void {
  stateful.sources.clear();
  stateful.places.clear();
}

beforeEach(() => {
  vi.clearAllMocks();
  resetStores();
  mockGuardOwner();
  stateful.sources.set('src-a', { id: 'src-a', treeId: 'tree-1', title: '@S1@' });
});

beforeAll(async () => {
  const port = 37800 + (process.pid % 600);
  BASE = `http://127.0.0.1:${port}`;
  process.env['API_PORT'] = String(port);
  const proto = (express as unknown as { application: { listen: (...a: unknown[]) => import('node:http').Server } })
    .application;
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
      /* belum siap */
    }
    if (Date.now() > deadline) throw new Error('server failed to start');
    await new Promise((r) => setTimeout(r, 200));
  }
}, 20000);

afterAll(async () => {
  serverHandle?.close();
});

describe('PUT places/upsert (v471 AC3)', () => {
  it('(1) tanpa auth dijawab 401', async () => {
    const r = await call('PUT', '/api/v1/trees/tree-1/places/upsert', { displayName: 'Jakarta' }, false);
    expect(r.status).toBe(401);
    expect(stateful.places.size).toBe(0);
  });

  it('(2) body kosong dijawab 400 invalid_body', async () => {
    const r = await call('PUT', '/api/v1/trees/tree-1/places/upsert', {});
    expect(r.status).toBe(400);
    expect(r.body['code']).toBe('invalid_body');
  });

  it('(3) create baru menyimpan normalizedName lowercase dengan spasi diciutkan', async () => {
    const r = await call('PUT', '/api/v1/trees/tree-1/places/upsert', { displayName: '  Jakarta  Pusat ' });
    expect(r.status).toBe(200);
    const stored = stateful.places.get(r.body['id'] as string);
    expect(stored?.['normalizedName']).toBe('jakarta pusat');
    expect(stored?.['displayName']).toBe('Jakarta  Pusat');
    expect(stored?.['treeId']).toBe('tree-1');
  });

  it('(4) panggilan kedua displayName sama mengembalikan id sama tanpa baris baru', async () => {
    const first = await call('PUT', '/api/v1/trees/tree-1/places/upsert', { displayName: 'Bandung' });
    const again = await call('PUT', '/api/v1/trees/tree-1/places/upsert', { displayName: 'Bandung' });
    expect(again.status).toBe(200);
    expect(again.body['id']).toBe(first.body['id']);
    expect(stateful.places.size).toBe(1);
  });

  it('(5) beda kapitalisasi dan spasi menghasilkan id sama', async () => {
    const a = await call('PUT', '/api/v1/trees/tree-1/places/upsert', { displayName: 'Surabaya' });
    const b = await call('PUT', '/api/v1/trees/tree-1/places/upsert', { displayName: 'SURABAYA' });
    expect(b.body['id']).toBe(a.body['id']);
    expect(stateful.places.size).toBe(1);
  });

  it('(6) lang tersimpan saat create, panggilan berikutnya tidak menimpa nilai pertama', async () => {
    const first = await call('PUT', '/api/v1/trees/tree-1/places/upsert', { displayName: 'Yogya', lang: 'jv' });
    expect(first.status).toBe(200);
    expect(stateful.places.get(first.body['id'] as string)?.['lang']).toBe('jv');
    const second = await call('PUT', '/api/v1/trees/tree-1/places/upsert', { displayName: 'Yogya', lang: 'id' });
    expect(second.body['id']).toBe(first.body['id']);
    expect(stateful.places.get(first.body['id'] as string)?.['lang']).toBe('jv');
  });

  it('(7) latitude bukan number dijawab 400 invalid_body', async () => {
    const r = await call('PUT', '/api/v1/trees/tree-1/places/upsert', { displayName: 'Medan', latitude: '3.5' });
    expect(r.status).toBe(400);
    expect(r.body['code']).toBe('invalid_body');
    expect(stateful.places.size).toBe(0);
  });
});

describe('PUT sources/upsert refn (v471 AC2)', () => {
  it('(8) source baru menyimpan refn dan refnType', async () => {
    const r = await call('PUT', '/api/v1/trees/tree-1/sources/upsert', {
      pointer: '@S7@',
      refn: 'BATCH-42',
      refnType: 'archive',
    });
    expect(r.status).toBe(200);
    const stored = stateful.sources.get(r.body['id'] as string);
    expect(stored?.['refn']).toBe('BATCH-42');
    expect(stored?.['refnType']).toBe('archive');
  });

  it('(9) re-upsert pointer sama idempoten dan refn terisi tidak tertimpa', async () => {
    const first = await call('PUT', '/api/v1/trees/tree-1/sources/upsert', { pointer: '@S8@', refn: 'R1' });
    const again = await call('PUT', '/api/v1/trees/tree-1/sources/upsert', { pointer: '@S8@', refn: 'R2' });
    expect(again.body['id']).toBe(first.body['id']);
    const stored = stateful.sources.get(first.body['id'] as string);
    expect(stored?.['refn']).toBe('R1');
    expect(stateful.sources.size).toBe(2); // seed src-a plus satu baru
  });

  it('(10) refn bertipe bukan string dijawab 400 invalid_body', async () => {
    const r = await call('PUT', '/api/v1/trees/tree-1/sources/upsert', { pointer: '@S9@', refn: 42 });
    expect(r.status).toBe(400);
    expect(r.body['code']).toBe('invalid_body');
  });
});
