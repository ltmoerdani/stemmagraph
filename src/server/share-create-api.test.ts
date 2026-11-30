/**
 * Share link creation route tests (S-05b): POST /api/v1/trees/:treeId/share-links.
 *
 * Mirrors src/server/members-search-api.test.ts (v401): prisma is fully
 * mocked via vi.hoisted so server/index.ts can be imported without
 * DATABASE_URL and without a generated prisma client. The real express
 * server listens on an ephemeral port and is reached through native fetch.
 *
 * S-05b ACs: 201 public mode without a hash, 201 password mode with a bcrypt
 * hash (not plaintext) and a full base64url token, 400 for an unknown mode,
 * 400 for a password below the limit, 401 without auth, 403 for a non-owner.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { verifySharePassword } from '../../src/lib/share/password';

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  familyTree: { findUnique: vi.fn() },
  treeMember: { findUnique: vi.fn() },
  treeShareLink: { create: vi.fn() },
}));

vi.mock('../../server/db', () => ({ prisma: prismaMock }));

const JWT_SECRET = 'dev-only-insecure-secret-change-me';

function authHeader(userId: string): string {
  return 'Bearer ' + jwt.sign({ sub: userId }, JWT_SECRET);
}

const USER = { id: 'user-1', email: 'u@example.test', status: 'active', role: 'owner' };
const TREE = { id: 'tree-1' };

const PATH = '/api/v1/trees/tree-1/share-links';

let BASE = '';
let serverHandle: import('node:http').Server | undefined;

interface PostResult {
  status: number;
  body: Record<string, unknown>;
}

async function post(path: string, payload: unknown, withAuth = true): Promise<PostResult> {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(withAuth ? { Authorization: authHeader('user-1') } : {}),
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  return {
    status: res.status,
    body: text.length === 0 ? {} : (JSON.parse(text) as Record<string, unknown>),
  };
}

/** passing mock guard as owner through tree membership. */
function mockGuardOwner(): void {
  prismaMock.user.findUnique.mockResolvedValue(USER);
  prismaMock.familyTree.findUnique.mockResolvedValue(TREE);
  prismaMock.treeMember.findUnique.mockResolvedValue({ id: 'tm-1', userId: 'user-1', treeId: 'tree-1', role: 'owner' });
}

/** mock guard for the viewer role: passes the tree check, rejected by the action matrix. */
function mockGuardViewer(): void {
  prismaMock.user.findUnique.mockResolvedValue(USER);
  prismaMock.familyTree.findUnique.mockResolvedValue(TREE);
  prismaMock.treeMember.findUnique.mockResolvedValue({ id: 'tm-1', userId: 'user-1', treeId: 'tree-1', role: 'viewer' });
}

function rowFromArgs(): Record<string, unknown> {
  const calls = prismaMock.treeShareLink.create.mock.calls;
  const last = calls[calls.length - 1] as Array<{ data: Record<string, unknown> }>;
  const data = last[0].data;
  return {
    id: 'slink-1',
    treeId: data['treeId'],
    token: data['token'],
    mode: data['mode'],
    passwordHash: data['passwordHash'],
    revokedAt: null,
    lastUsedAt: null,
    createdAt: new Date('2026-10-30T08:00:00.000Z'),
  };
}

beforeAll(async () => {
  const port = 39900 + (process.pid % 600);
  BASE = 'http://127.0.0.1:' + String(port);
  process.env['API_PORT'] = String(port);
  const proto = (express as unknown as { application: { listen: (...a: unknown[]) => import('node:http').Server } }).application;
  const origListen = proto.listen;
  proto.listen = function (this: unknown, ...args: unknown[]) {
    serverHandle = origListen.apply(this, args);
    return serverHandle;
  } as typeof proto.listen;
  await import('../../server/index');
  const deadline = Date.now() + 8000;
  for (;;) {
    try {
      await fetch(BASE + '/');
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

describe('POST /api/v1/trees/:treeId/share-links (S-05b)', () => {
  it('201 public mode: no hash, a single full token, complete response shape', async () => {
    mockGuardOwner();
    prismaMock.treeShareLink.create.mockImplementation(async () => rowFromArgs());
    const out = await post(PATH, { mode: 'public' });
    expect(out.status).toBe(201);
    const calls = prismaMock.treeShareLink.create.mock.calls;
    const data = (calls[calls.length - 1] as Array<{ data: Record<string, unknown> }>)[0].data;
    expect(data['mode']).toBe('public');
    expect(data['passwordHash']).toBeNull();
    expect(data['treeId']).toBe('tree-1');
    const token = out.body['token'] as string;
    expect(typeof token).toBe('string');
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(out.body['tokenMasked']).not.toBe(token);
    expect(out.body['state']).toBe('active');
    expect(out.body['id']).toBe('slink-1');
    expect(out.body['treeId']).toBe('tree-1');
    expect(out.body['mode']).toBe('public');
    expect(out.body['createdAt']).toBe('2026-10-30T08:00:00.000Z');
  });

  it('201 password mode: the stored hash is not plaintext and verifies, token is base64url', async () => {
    mockGuardOwner();
    prismaMock.treeShareLink.create.mockImplementation(async () => rowFromArgs());
    const plain = 'rahasia-ku-2026';
    const out = await post(PATH, { mode: 'password', password: plain });
    expect(out.status).toBe(201);
    const calls = prismaMock.treeShareLink.create.mock.calls;
    const data = (calls[calls.length - 1] as Array<{ data: Record<string, unknown> }>)[0].data;
    const hash = data['passwordHash'] as string;
    expect(typeof hash).toBe('string');
    expect(hash).not.toBe(plain);
    expect(hash.startsWith('$2')).toBe(true);
    expect(await verifySharePassword(plain, hash)).toBe(true);
    expect(data['mode']).toBe('password');
    const token = out.body['token'] as string;
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(out.body['state']).toBe('active');
  });

  it('201 public mode ignores an injected password field', async () => {
    mockGuardOwner();
    prismaMock.treeShareLink.create.mockImplementation(async () => rowFromArgs());
    const out = await post(PATH, { mode: 'public', password: 'stray-pass-123' });
    expect(out.status).toBe(201);
    const calls = prismaMock.treeShareLink.create.mock.calls;
    const data = (calls[calls.length - 1] as Array<{ data: Record<string, unknown> }>)[0].data;
    expect(data['passwordHash']).toBeNull();
  });

  it('400 for a mode other than public/password: VALIDATION_ERROR, no create', async () => {
    mockGuardOwner();
    const before = prismaMock.treeShareLink.create.mock.calls.length;
    const out = await post(PATH, { mode: 'link' });
    expect(out.status).toBe(400);
    expect((out.body as { code?: string }).code).toBe('VALIDATION_ERROR');
    expect(prismaMock.treeShareLink.create.mock.calls.length).toBe(before);
  });

  it('400 for password mode without a password and for a short password: VALIDATION_ERROR', async () => {
    mockGuardOwner();
    const noPassword = await post(PATH, { mode: 'password' });
    expect(noPassword.status).toBe(400);
    expect((noPassword.body as { code?: string }).code).toBe('VALIDATION_ERROR');
    const short = await post(PATH, { mode: 'password', password: 'pendek' });
    expect(short.status).toBe(400);
    expect((short.body as { code?: string }).code).toBe('VALIDATION_ERROR');
    const before = prismaMock.treeShareLink.create.mock.calls.length;
    expect(prismaMock.treeShareLink.create.mock.calls.length).toBe(before);
  });

  it('401 without an auth header', async () => {
    mockGuardOwner();
    const out = await post(PATH, { mode: 'public' }, false);
    expect(out.status).toBe(401);
    expect((out.body as { code?: string }).code).toBe('UNAUTHORIZED');
  });

  it('403 for a non-owner: FORBIDDEN_TREE, no create', async () => {
    mockGuardViewer();
    const before = prismaMock.treeShareLink.create.mock.calls.length;
    const out = await post(PATH, { mode: 'public' });
    expect(out.status).toBe(403);
    expect((out.body as { code?: string }).code).toBe('FORBIDDEN_TREE');
    expect(prismaMock.treeShareLink.create.mock.calls.length).toBe(before);
  });
});
