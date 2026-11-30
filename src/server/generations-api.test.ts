/**
 * Dedicated generations route tests v284 phase ii
 * (GET /api/v1/trees/:treeId/stats/generations).
 *
 * Mirrors src/lib/stats/citation-coverage-api.test.ts (v281): prisma is fully
 * mocked via vi.hoisted so server/index.ts can be imported without
 * DATABASE_URL and without a generated prisma client. The real express
 * server listens on an ephemeral port (API_PORT) and is reached through
 * native fetch.
 *
 * v284 contract ACs: 401 Bearer challenge, 403 FORBIDDEN_TREE without
 * WWW-Authenticate, 404 for an empty tree, 200 for an empty tree with
 * generationCount 0, a 3-generation chain counting 3, child rels reversing
 * to the same as the equivalent parent rels, spouse ignored, response keys
 * exactly generationCount, 304 replaying ETag and Cache-Control, the exact
 * Cache-Control private no-cache, and 500 GENERATIONS_ERROR.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  familyTree: { findUnique: vi.fn() },
  treeMember: { findUnique: vi.fn() },
  familyRelationship: { findMany: vi.fn() },
}));

vi.mock('../../server/db', () => ({ prisma: prismaMock }));

const JWT_SECRET = 'dev-only-insecure-secret-change-me';

function authHeader(userId: string): string {
  return `Bearer ${jwt.sign({ sub: userId }, JWT_SECRET)}`;
}

const USER = { id: 'user-1', email: 'u@example.test', status: 'active', role: 'owner' };
const TREE = { id: 'tree-1' };

const PATH = '/api/v1/trees/tree-1/stats/generations';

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

interface RelRow {
  memberId: string;
  relatedId: string;
  type: string;
}

/** Chain gp p c: gp is the parent of p, p is the parent of c, 3 generations. */
function rantaiParent(): RelRow[] {
  return [
    { memberId: 'gp', relatedId: 'p', type: 'parent' },
    { memberId: 'p', relatedId: 'c', type: 'parent' },
  ];
}

beforeAll(async () => {
  const port = 39800 + (process.pid % 600);
  BASE = `http://127.0.0.1:${port}`;
  process.env['API_PORT'] = String(port);
  const proto = (express as unknown as { application: { listen: (...a: unknown[]) => import('node:http').Server } }).application;
  const origListen = proto.listen;
  proto.listen = function (this: unknown, ...args: unknown[]) {
    serverHandle = origListen.apply(this, args);
    return serverHandle;
  } as typeof proto.listen;
  await import('../../server/index');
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

describe('v284 generations endpoint', () => {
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

  it('404 when the tree does not exist', async () => {
    prismaMock.user.findUnique.mockResolvedValue(USER);
    prismaMock.familyTree.findUnique.mockResolvedValue(null);
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(404);
    expect(body['code']).toBe('NOT_FOUND');
  });

  it('200 an empty tree has generationCount 0', async () => {
    mockGuardAman();
    prismaMock.familyRelationship.findMany.mockResolvedValue([]);
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['generationCount']).toBe(0);
  });

  it('200 a 3-generation chain via parent rels gives generationCount 3', async () => {
    mockGuardAman();
    prismaMock.familyRelationship.findMany.mockResolvedValue(rantaiParent());
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['generationCount']).toBe(3);
  });

  it('200 child rels reverse correctly, count equal to the equivalent parent rels', async () => {
    mockGuardAman();
    prismaMock.familyRelationship.findMany.mockResolvedValue([
      { memberId: 'p', relatedId: 'gp', type: 'child' },
      { memberId: 'c', relatedId: 'p', type: 'child' },
    ]);
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['generationCount']).toBe(3);
  });

  it('200 spouse rels and unknown types are ignored', async () => {
    mockGuardAman();
    prismaMock.familyRelationship.findMany.mockResolvedValue([
      { memberId: 'a', relatedId: 'b', type: 'spouse' },
      { memberId: 'c', relatedId: 'x', type: 'nonsense' },
    ]);
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(body['generationCount']).toBe(0);
  });

  it('200 response keys are EXACTLY generationCount with no per-member fields', async () => {
    mockGuardAman();
    prismaMock.familyRelationship.findMany.mockResolvedValue(rantaiParent());
    const { body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(Object.keys(body)).toEqual(['generationCount']);
    expect(Object.keys(body)).not.toContain('depthByMember');
    expect(Object.keys(body)).not.toContain('members');
    expect(Object.keys(body)).not.toContain('id');
    expect(Object.keys(body)).not.toContain('name');
  });

  it('200 carries Cache-Control private, no-cache and a strong ETag', async () => {
    mockGuardAman();
    prismaMock.familyRelationship.findMany.mockResolvedValue(rantaiParent());
    const { status, etag, cacheControl } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(cacheControl).toBe('private, no-cache');
    expect(etag).toMatch(/^"[0-9a-f]{64}"$/);
  });

  it('304 when If-None-Match matches a hex value without prefix, replaying the ETag and Cache-Control headers', async () => {
    mockGuardAman();
    prismaMock.familyRelationship.findMany.mockResolvedValue(rantaiParent());
    const first = await get(PATH, { authorization: authHeader('user-1') });
    const etag = first.etag ?? '';
    const bareHex = etag.replace(/^W\//, '').replaceAll('"', '');
    const second = await get(PATH, { authorization: authHeader('user-1'), 'if-none-match': bareHex });
    expect(second.status).toBe(304);
    expect(second.etag).toBe(etag);
    expect(second.cacheControl).toBe('private, no-cache');
  });

  it('200 when the client sends a different If-None-Match, a fresh 200 payload is still returned', async () => {
    mockGuardAman();
    prismaMock.familyRelationship.findMany.mockResolvedValue(rantaiParent());
    const res = await get(PATH, { authorization: authHeader('user-1'), 'if-none-match': '"etag-lama-selalu-beda"' });
    expect(res.status).toBe(200);
  });

  it('500 when the prisma query fails, with body GENERATIONS_ERROR', async () => {
    mockGuardAman();
    prismaMock.familyRelationship.findMany.mockRejectedValue(new Error('db down'));
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(500);
    expect(body['code']).toBe('GENERATIONS_ERROR');
  });
});
