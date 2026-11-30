/**
 * Dedicated tree-health route tests v293 phase ii
 * (GET /api/v1/trees/:treeId/stats/tree-health).
 *
 * Mirrors src/server/stats/marriage-months-api.test.ts (v291): prisma is
 * fully mocked via vi.hoisted so server/index.ts can be imported without
 * DATABASE_URL and without a generated prisma client. The real express
 * server listens on an ephemeral port (API_PORT) and is reached through
 * native fetch. The pure tree-health module (v292) is NOT changed; the
 * graph mapping is done server-side from relationship rows of type
 * 'parent', spouse rows are ignored.
 *
 * Firm contract ACs v293: 401 Bearer challenge, 403 FORBIDDEN_TREE
 * without WWW-Authenticate, 400 TREE_HEALTH_ROOT_REQUIRED when rootId is
 * missing or empty, 400 TREE_HEALTH_MAXGEN_INVALID for maxGenerations 0,
 * 21, or non-integer, 404 ROOT_NOT_FOUND when rootId is absent from the
 * tree, single-member depth {0,0}, completeness per generation over 2^g
 * slots, DAG collapse counted per unique individual, 304 replaying ETag
 * and Cache-Control, 500 TREE_HEALTH_ERROR, and a response whose keys are
 * exactly the four aggregates with no per-individual fields.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  familyTree: { findUnique: vi.fn() },
  treeMember: { findUnique: vi.fn() },
  familyMember: { findMany: vi.fn() },
  familyRelationship: { findMany: vi.fn() },
}));

vi.mock('../../../server/db', () => ({ prisma: prismaMock }));

const JWT_SECRET = 'dev-only-insecure-secret-change-me';

function authHeader(userId: string): string {
  return `Bearer ${jwt.sign({ sub: userId }, JWT_SECRET)}`;
}

const USER = { id: 'user-1', email: 'u@example.test', status: 'active', role: 'owner' };
const TREE = { id: 'tree-1' };

const PATH = '/api/v1/trees/tree-1/stats/tree-health';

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

function memberRows(ids: string[]): { id: string }[] {
  return ids.map((id) => ({ id }));
}

function parentRel(parentId: string, childId: string): { memberId: string; relatedId: string; type: string } {
  return { memberId: parentId, relatedId: childId, type: 'parent' };
}

interface Depth {
  ancestral: number;
  descendant: number;
}

interface Row {
  generation: number;
  known: number;
  total: number;
  fraction: number;
}

interface HealthPayload {
  rootId: string;
  maxGenerations: number;
  generationDepth: Depth;
  pedigreeCompleteness: Row[];
}

beforeAll(async () => {
  const port = 39800 + (process.pid % 600);
  BASE = `http://127.0.0.1:${port}`;
  process.env['API_PORT'] = String(port);
  const proto = (express as unknown as { application: { listen: (...a: unknown[]) => import('node:http').Server } }).application;
  const origListen = proto.listen;
  proto.listen = function (this: unknown, ...a: unknown[]) {
    serverHandle = origListen.apply(this, a);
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

describe('v293 tree-health endpoint', () => {
  it('401 without credentials with a WWW-Authenticate: Bearer header', async () => {
    prismaMock.user.findUnique.mockResolvedValue(USER);
    prismaMock.familyTree.findUnique.mockResolvedValue(TREE);
    const { status, wwwAuthenticate } = await get(`${PATH}?rootId=r`);
    expect(status).toBe(401);
    expect(wwwAuthenticate).toBe('Bearer');
  });

  it('403 for a non-member without a WWW-Authenticate header', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ ...USER, role: 'member' });
    prismaMock.familyTree.findUnique.mockResolvedValue(TREE);
    prismaMock.treeMember.findUnique.mockResolvedValue(null);
    const { status, body, wwwAuthenticate } = await get(`${PATH}?rootId=r`, { authorization: authHeader('user-1') });
    expect(status).toBe(403);
    expect(body['code']).toBe('FORBIDDEN_TREE');
    expect(wwwAuthenticate).toBeNull();
  });

  it('400 missing rootId: code TREE_HEALTH_ROOT_REQUIRED', async () => {
    mockGuardAman();
    const { status, body } = await get(PATH, { authorization: authHeader('user-1') });
    expect(status).toBe(400);
    expect(body['code']).toBe('TREE_HEALTH_ROOT_REQUIRED');
  });

  it('400 for an empty rootId: code TREE_HEALTH_ROOT_REQUIRED', async () => {
    mockGuardAman();
    const { status, body } = await get(`${PATH}?rootId=`, { authorization: authHeader('user-1') });
    expect(status).toBe(400);
    expect(body['code']).toBe('TREE_HEALTH_ROOT_REQUIRED');
  });

  it('400 maxGenerations 0: code TREE_HEALTH_MAXGEN_INVALID', async () => {
    mockGuardAman();
    const { status, body } = await get(`${PATH}?rootId=r&maxGenerations=0`, { authorization: authHeader('user-1') });
    expect(status).toBe(400);
    expect(body['code']).toBe('TREE_HEALTH_MAXGEN_INVALID');
  });

  it('400 maxGenerations 21: code TREE_HEALTH_MAXGEN_INVALID', async () => {
    mockGuardAman();
    const { status, body } = await get(`${PATH}?rootId=r&maxGenerations=21`, { authorization: authHeader('user-1') });
    expect(status).toBe(400);
    expect(body['code']).toBe('TREE_HEALTH_MAXGEN_INVALID');
  });

  it('400 maxGenerations non-integer 8.5: code TREE_HEALTH_MAXGEN_INVALID', async () => {
    mockGuardAman();
    const { status, body } = await get(`${PATH}?rootId=r&maxGenerations=8.5`, { authorization: authHeader('user-1') });
    expect(status).toBe(400);
    expect(body['code']).toBe('TREE_HEALTH_MAXGEN_INVALID');
  });

  it('404 when rootId does not exist in the tree: code ROOT_NOT_FOUND', async () => {
    mockGuardAman();
    prismaMock.familyMember.findMany.mockResolvedValue(memberRows(['a', 'b']));
    prismaMock.familyRelationship.findMany.mockResolvedValue([]);
    const { status, body } = await get(`${PATH}?rootId=tidak-ada`, { authorization: authHeader('user-1') });
    expect(status).toBe(404);
    expect(body['code']).toBe('ROOT_NOT_FOUND');
  });

  it('200 for a one-person tree: depth {0,0} and rows gen1..gen8 known 0', async () => {
    mockGuardAman();
    prismaMock.familyMember.findMany.mockResolvedValue(memberRows(['r']));
    prismaMock.familyRelationship.findMany.mockResolvedValue([]);
    const { status, body } = await get(`${PATH}?rootId=r`, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    const payload = body as unknown as HealthPayload;
    expect(payload.generationDepth).toEqual({ ancestral: 0, descendant: 0 });
    expect(payload.pedigreeCompleteness).toHaveLength(8);
    expect(payload.pedigreeCompleteness[0]).toEqual({ generation: 1, known: 0, total: 2, fraction: 0 });
    expect(payload.pedigreeCompleteness[7]).toEqual({ generation: 8, known: 0, total: 256, fraction: 0 });
  });

  it('200 nuclear family: gen1 2/2, gen2 3/4, spouse rows ignored', async () => {
    mockGuardAman();
    // The child has father and mother as parents; the father has
    // grandfather and grandmother; the mother only has mdb, so gen2 has
    // 3 of 4 slots known.
    prismaMock.familyMember.findMany.mockResolvedValue(
      memberRows(['anak', 'ayah', 'ibu', 'kakek', 'nenek', 'mdb'])
    );
    prismaMock.familyRelationship.findMany.mockResolvedValue([
      parentRel('ayah', 'anak'),
      parentRel('ibu', 'anak'),
      parentRel('kakek', 'ayah'),
      parentRel('nenek', 'ayah'),
      parentRel('mdb', 'ibu'),
      { memberId: 'ayah', relatedId: 'ibu', type: 'spouse' },
    ]);
    const { status, body } = await get(`${PATH}?rootId=anak`, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    const payload = body as unknown as HealthPayload;
    expect(payload.generationDepth).toEqual({ ancestral: 2, descendant: 0 });
    const rows = payload.pedigreeCompleteness;
    expect(rows[0]).toEqual({ generation: 1, known: 2, total: 2, fraction: 1 });
    expect(rows[1]).toEqual({ generation: 2, known: 3, total: 4, fraction: 0.75 });
    expect(rows[2]).toEqual({ generation: 3, known: 0, total: 8, fraction: 0 });
  });

  it('200 Wikipedia anchor: gen3 has 6 of 8 slots filled', async () => {
    mockGuardAman();
    // child, parents p1 p2, grandparents g1 through g4, great-grandparents gg1 through
    // gg6 exists only on the g1 g2 g3 side; the g4 side is empty, gen3 known 6 of 8.
    prismaMock.familyMember.findMany.mockResolvedValue(
      memberRows(['anak', 'p1', 'p2', 'g1', 'g2', 'g3', 'g4', 'gg1', 'gg2', 'gg3', 'gg4', 'gg5', 'gg6'])
    );
    prismaMock.familyRelationship.findMany.mockResolvedValue([
      parentRel('p1', 'anak'),
      parentRel('p2', 'anak'),
      parentRel('g1', 'p1'),
      parentRel('g2', 'p1'),
      parentRel('g3', 'p2'),
      parentRel('g4', 'p2'),
      parentRel('gg1', 'g1'),
      parentRel('gg2', 'g1'),
      parentRel('gg3', 'g2'),
      parentRel('gg4', 'g2'),
      parentRel('gg5', 'g3'),
      parentRel('gg6', 'g3'),
    ]);
    const { status, body } = await get(`${PATH}?rootId=anak`, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    const payload = body as unknown as HealthPayload;
    expect(payload.generationDepth).toEqual({ ancestral: 3, descendant: 0 });
    const rows = payload.pedigreeCompleteness;
    expect(rows[2]).toEqual({ generation: 3, known: 6, total: 8, fraction: 0.75 });
  });

  it('200 duplicate-ancestor DAG collapse: known counts the set, not the edge count', async () => {
    mockGuardAman();
    // Child of a first cousin: f and m share the same parents gf gm, so
    // gen2 has 4 slots but only 2 unique individuals.
    prismaMock.familyMember.findMany.mockResolvedValue(
      memberRows(['anak', 'f', 'm', 'gf', 'gm'])
    );
    prismaMock.familyRelationship.findMany.mockResolvedValue([
      parentRel('f', 'anak'),
      parentRel('m', 'anak'),
      parentRel('gf', 'f'),
      parentRel('gm', 'f'),
      parentRel('gf', 'm'),
      parentRel('gm', 'm'),
    ]);
    const { status, body } = await get(`${PATH}?rootId=anak`, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    const payload = body as unknown as HealthPayload;
    expect(payload.generationDepth).toEqual({ ancestral: 2, descendant: 0 });
    const rows = payload.pedigreeCompleteness;
    expect(rows[0]).toEqual({ generation: 1, known: 2, total: 2, fraction: 1 });
    expect(rows[1]).toEqual({ generation: 2, known: 2, total: 4, fraction: 0.5 });
    expect(rows[2]).toEqual({ generation: 3, known: 0, total: 8, fraction: 0 });
  });

  it('304 replays ETag and Cache-Control when If-None-Match matches', async () => {
    mockGuardAman();
    prismaMock.familyMember.findMany.mockResolvedValue(memberRows(['r']));
    prismaMock.familyRelationship.findMany.mockResolvedValue([]);
    const first = await get(`${PATH}?rootId=r`, { authorization: authHeader('user-1') });
    expect(first.status).toBe(200);
    const etag = first.etag ?? '';
    const bareHex = etag.replace(/^W\//, '').replaceAll('"', '');
    const second = await get(`${PATH}?rootId=r`, { authorization: authHeader('user-1'), 'if-none-match': bareHex });
    expect(second.status).toBe(304);
    expect(second.etag).toBe(etag);
    expect(second.cacheControl).toBe('private, no-cache');
  });

  it('200 determinism: rows generation ordered 1 through maxGenerations', async () => {
    mockGuardAman();
    prismaMock.familyMember.findMany.mockResolvedValue(memberRows(['r']));
    prismaMock.familyRelationship.findMany.mockResolvedValue([]);
    const { status, body } = await get(`${PATH}?rootId=r&maxGenerations=5`, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    const payload = body as unknown as HealthPayload;
    expect(payload.pedigreeCompleteness.map((row) => row.generation)).toEqual([1, 2, 3, 4, 5]);
    expect(payload.maxGenerations).toBe(5);
  });

  it('200 response keys are exactly the four aggregates with no per-individual fields', async () => {
    mockGuardAman();
    prismaMock.familyMember.findMany.mockResolvedValue(memberRows(['root-utama', 'member-rahasia']));
    prismaMock.familyRelationship.findMany.mockResolvedValue([]);
    const { status, body } = await get(`${PATH}?rootId=root-utama`, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(Object.keys(body)).toEqual(['rootId', 'maxGenerations', 'generationDepth', 'pedigreeCompleteness']);
    expect(JSON.stringify(body)).not.toContain('member-rahasia');
  });

  it('500 on an error path returns code TREE_HEALTH_ERROR', async () => {
    mockGuardAman();
    prismaMock.familyMember.findMany.mockRejectedValueOnce(new Error('db boom'));
    const { status, body } = await get(`${PATH}?rootId=r`, { authorization: authHeader('user-1') });
    expect(status).toBe(500);
    expect(body['code']).toBe('TREE_HEALTH_ERROR');
    expect(body['message']).toContain('db boom');
  });

  it('200 carries the exact Cache-Control private no-cache and a strong 64-hex ETag', async () => {
    mockGuardAman();
    prismaMock.familyMember.findMany.mockResolvedValue(memberRows(['r']));
    prismaMock.familyRelationship.findMany.mockResolvedValue([]);
    const { status, etag, cacheControl } = await get(`${PATH}?rootId=r`, { authorization: authHeader('user-1') });
    expect(status).toBe(200);
    expect(cacheControl).toBe('private, no-cache');
    expect(etag).toMatch(/^"[0-9a-f]{64}"$/);
  });
});
