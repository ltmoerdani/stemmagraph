import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, RequestHandler, Response } from 'express';
import { buildErasureRequestEvent } from '../../lib/consent/erasure-routes';
import {
  createErasureExpressAdapter,
  type ErasureExpressHost,
  type ErasurePrismaClient,
} from './erasure-express-adapter';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rotateDek } from '../../lib/crypto/family-key-store';

const T0 = '2026-09-17T00:00:00.000Z';
const ERASURE_PATH = '/api/v1/members/:memberId/erasure';

/** Fake req: just params, user and body, enough to map through the adapter. */
interface FakeRequest {
  params: Record<string, string>;
  user?: { id?: string };
  body?: unknown;
}

/** Fake res: the last status and json are recorded for assertions. */
interface FakeResponse {
  statusCode: number;
  body: unknown;
  status(code: number): FakeResponse;
  json(payload: unknown): FakeResponse;
}

function createRes() {
  let settle: (res: FakeResponse) => void = () => undefined;
  const done = new Promise<FakeResponse>((resolve) => {
    settle = resolve;
  });
  const res: FakeResponse = {
    statusCode: 0,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      settle(this);
      return this;
    },
  };
  return { res, done };
}

/** Fake host: keeps registered handlers and provides invoke req/res. */
function createMockHost() {
  const routes: Array<{ method: 'get' | 'post' | 'delete'; path: string; handler: RequestHandler }> = [];
  const host: ErasureExpressHost = {
    get: (path, handler) => {
      routes.push({ method: 'get', path, handler });
      return routes.length;
    },
    post: (path, handler) => {
      routes.push({ method: 'post', path, handler });
      return routes.length;
    },
    delete: (path, handler) => {
      routes.push({ method: 'delete', path, handler });
      return routes.length;
    },
  };
  function find(method: 'get' | 'post' | 'delete', path: string): RequestHandler {
    const route = routes.find((r) => r.method === method && r.path === path);
    if (!route) {
      throw new Error(`route not registered: ${method} ${path}`);
    }
    return route.handler;
  }
  async function invoke(method: 'get' | 'post' | 'delete', path: string, req: FakeRequest): Promise<FakeResponse> {
    const { res, done } = createRes();
    find(method, path)(
      req as unknown as Request,
      res as unknown as Response,
      () => undefined,
    );
    return done;
  }
  return { host, routes, find, invoke };
}

type FindManyArgs = Parameters<ErasurePrismaClient['event']['findMany']>[0];
type LedgerRow = { type: string; payloadJson: string; createdAt: Date };

/** In-memory prisma: filters by "type in" only (no contains), sorts by createdAt. */
function createMockPrisma(seed: LedgerRow[] = [], treeId: string | null = null) {
  const rows: LedgerRow[] = [...seed];
  const findManyArgs: FindManyArgs[] = [];
  const findUnique = vi.fn(async () => (treeId ? { treeId } : null));
  const prisma: ErasurePrismaClient = {
    familyMember: {
      findUnique,
    },
    treeMember: {
      findMany: async () => [{ user: { id: 'u-owner', status: 'active' } }],
    },
    notification: {
      findFirst: async () => null,
      createMany: vi.fn(async () => ({ count: 0 })),
    },
    event: {
      findMany: async (args) => {
        findManyArgs.push(args);
        return rows
          .filter((row) => args.where.type.in.includes(row.type))
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map((row) => ({ type: row.type, payloadJson: row.payloadJson }));
      },
      create: async (args) => {
        rows.push({ type: args.data.type, payloadJson: args.data.payloadJson, createdAt: new Date() });
        return args.data;
      },
    },
  };
  return { prisma, rows, findManyArgs, findUnique };
}

function seedRequest(memberId = 'm-1', iso = T0): LedgerRow {
  const base = buildErasureRequestEvent(memberId, iso);
  return { type: base.type, payloadJson: base.payloadJson, createdAt: new Date(iso) };
}

function buildAdapter(seed: LedgerRow[] = [], treeId: string | null = null) {
  const hostBox = createMockHost();
  const prismaBox = createMockPrisma(seed, treeId);
  createErasureExpressAdapter({ app: hostBox.host, prisma: prismaBox.prisma });
  return { ...hostBox, ...prismaBox };
}

function reqOf(memberId = 'm-1', overrides: Partial<FakeRequest> = {}): FakeRequest {
  return { params: { memberId }, user: { id: 'u-9' }, body: {}, ...overrides };
}

interface RespBody {
  code?: string;
  message?: string;
  request?: { status?: string; memberId?: string };
}

function bodyOf(res: FakeResponse): RespBody {
  return res.body as RespBody;
}

describe('createErasureExpressAdapter', () => {
  it('registers the three erasure routes on the Express host', () => {
    const box = buildAdapter();
    expect(box.routes).toHaveLength(3);
    expect(box.routes.map((r) => r.method).sort()).toEqual(['delete', 'get', 'post']);
    expect(box.routes.every((r) => r.path === ERASURE_PATH)).toBe(true);
  });

  it('GET with an empty event ledger answers 404 not_found', async () => {
    const box = buildAdapter();
    const res = await box.invoke('get', ERASURE_PATH, reqOf());
    expect(res.statusCode).toBe(404);
    expect(bodyOf(res).code).toBe('not_found');
  });

  it('GET with a requested event answers 200 REQUESTED', async () => {
    const box = buildAdapter([seedRequest()]);
    const res = await box.invoke('get', ERASURE_PATH, reqOf());
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res).request?.status).toBe('REQUESTED');
    expect(bodyOf(res).request?.memberId).toBe('m-1');
  });

  it('GET forwards a per-type query without payloadJson contains', async () => {
    const box = buildAdapter([seedRequest()]);
    await box.invoke('get', ERASURE_PATH, reqOf('m-1'));
    expect(box.findManyArgs).toHaveLength(1);
    expect(box.findManyArgs[0].where).not.toHaveProperty('payloadJson');
    expect(box.findManyArgs[0].where.type.in).toEqual([
      'erasure.requested',
      'erasure.completed',
      'erasure.cancelled',
    ]);
    expect(box.findUnique).toHaveBeenCalledWith({
      where: { id: 'm-1' },
      select: { treeId: true },
    });
  });

  it('POST body without an action creates a requested event and answers 201', async () => {
    const box = buildAdapter();
    const res = await box.invoke('post', ERASURE_PATH, reqOf('m-1', { body: {} }));
    expect(res.statusCode).toBe(201);
    expect(bodyOf(res).request?.status).toBe('REQUESTED');
    expect(box.rows.map((r) => r.type)).toEqual(['erasure.requested']);
  });

  it('POST cancel action on REQUESTED answers 200 CANCELLED', async () => {
    const box = buildAdapter([seedRequest()]);
    const res = await box.invoke('post', ERASURE_PATH, reqOf('m-1', { body: { action: 'cancel' } }));
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res).request?.status).toBe('CANCELLED');
    expect(box.rows.map((r) => r.type)).toEqual(['erasure.requested', 'erasure.cancelled']);
  });

  it('POST cancel without a request adds no event and answers 404', async () => {
    const box = buildAdapter();
    const res = await box.invoke('post', ERASURE_PATH, reqOf('m-1', { body: { action: 'cancel' } }));
    expect(res.statusCode).toBe(404);
    expect(box.rows).toHaveLength(0);
  });

  it('POST duplicate request on REQUESTED answers 409 ERASURE_CONFLICT', async () => {
    const box = buildAdapter([seedRequest()]);
    const res = await box.invoke('post', ERASURE_PATH, reqOf('m-1', { body: {} }));
    expect(res.statusCode).toBe(409);
    expect(bodyOf(res).code).toBe('ERASURE_CONFLICT');
  });

  it('DELETE on REQUESTED answers 200 CANCELLED and adds an event', async () => {
    const box = buildAdapter([seedRequest()]);
    const res = await box.invoke('delete', ERASURE_PATH, reqOf());
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res).request?.status).toBe('CANCELLED');
    expect(box.rows).toHaveLength(2);
  });

  it('DELETE without a request answers 404 and adds no event', async () => {
    const box = buildAdapter();
    const res = await box.invoke('delete', ERASURE_PATH, reqOf());
    expect(res.statusCode).toBe(404);
    expect(bodyOf(res).code).toBe('not_found');
    expect(box.rows).toHaveLength(0);
  });

  it('an empty memberId param is mapped and an empty ledger answers 404', async () => {
    const box = buildAdapter([seedRequest()]);
    const res = await box.invoke('get', ERASURE_PATH, reqOf('', { params: {} }));
    expect(res.statusCode).toBe(404);
    expect(box.findManyArgs[0].where).not.toHaveProperty('payloadJson');
  });

  it('a prisma findMany failure on GET is mapped by the router to 400', async () => {
    const hostBox = createMockHost();
    const failing = {
      familyMember: { findUnique: async () => null },
      treeMember: { findMany: async () => [] },
      notification: { findFirst: async () => null, createMany: async () => ({ count: 0 }) },
      event: {
        findMany: async () => {
          throw new Error('db down');
        },
        create: async () => undefined,
      },
    } as unknown as ErasurePrismaClient;
    createErasureExpressAdapter({ app: hostBox.host, prisma: failing });
    const res = await hostBox.invoke('get', ERASURE_PATH, reqOf());
    expect(res.statusCode).toBe(400);
    expect(bodyOf(res).code).toBe('invalid_body');
  });

  it('a prisma create failure on POST is mapped by the router to 400', async () => {
    const hostBox = createMockHost();
    const failing = {
      familyMember: { findUnique: async () => null },
      treeMember: { findMany: async () => [] },
      notification: { findFirst: async () => null, createMany: async () => ({ count: 0 }) },
      event: {
        findMany: async () => [],
        create: async () => {
          throw new Error('db write failed');
        },
      },
    } as unknown as ErasurePrismaClient;
    createErasureExpressAdapter({ app: hostBox.host, prisma: failing });
    const res = await hostBox.invoke('post', ERASURE_PATH, reqOf('m-1', { body: {} }));
    expect(res.statusCode).toBe(400);
    expect(bodyOf(res).code).toBe('invalid_body');
  });

  it('the error response includes the not_found message from the router', async () => {
    const box = buildAdapter();
    const res = await box.invoke('get', ERASURE_PATH, reqOf());
    expect(bodyOf(res).message).toBe('erasure request not found');
  });
});

describe('createErasureExpressAdapter crypto wiring', () => {
  let keyDir = '';
  let originalMaster: string | undefined;

  beforeEach(() => {
    keyDir = mkdtempSync(join(tmpdir(), 'stmg-erasure-adapter-'));
    originalMaster = process.env.STMG_MASTER_KEY;
    process.env.STMG_KEY_DIR = keyDir;
  });

  afterEach(() => {
    if (originalMaster === undefined) {
      delete process.env.STMG_MASTER_KEY;
    } else {
      process.env.STMG_MASTER_KEY = originalMaster;
    }
    delete process.env.STMG_KEY_DIR;
    rmSync(keyDir, { recursive: true, force: true });
  });

  it('POST with keys available: payloadJson is stored as a v1: envelope and still reads back the event owned by the member', async () => {
    process.env.STMG_MASTER_KEY = randomBytes(32).toString('hex');
    const box = buildAdapter([], 'tree-adapter');
    const res = await box.invoke('post', ERASURE_PATH, reqOf('m-1', { body: {} }));
    expect(res.statusCode).toBe(201);
    expect(box.rows).toHaveLength(1);
    expect(box.rows[0]?.payloadJson.startsWith('v1:')).toBe(true);

    const get = await box.invoke('get', ERASURE_PATH, reqOf('m-1'));
    expect(get.statusCode).toBe(200);
    expect(bodyOf(get).request?.status).toBe('REQUESTED');
    expect(bodyOf(get).request?.memberId).toBe('m-1');
  });

  it('legacy path: treeId null, still writes plaintext and reads back unchanged', async () => {
    const box = buildAdapter([], null);
    const res = await box.invoke('post', ERASURE_PATH, reqOf('m-1', { body: {} }));
    expect(res.statusCode).toBe(201);
    expect(box.rows[0]?.payloadJson.startsWith('v1:')).toBe(false);
    expect(() => JSON.parse(box.rows[0]?.payloadJson ?? '')).not.toThrow();

    const get = await box.invoke('get', ERASURE_PATH, reqOf('m-1'));
    expect(get.statusCode).toBe(200);
    expect(bodyOf(get).request?.memberId).toBe('m-1');
  });

  it('owner notification emission still runs with the payload memberId when the payload is encrypted', async () => {
    process.env.STMG_MASTER_KEY = randomBytes(32).toString('hex');
    const box = buildAdapter([], 'tree-adapter');
    await box.invoke('post', ERASURE_PATH, reqOf('m-1', { body: {} }));
    expect(box.prisma.notification.createMany).toHaveBeenCalled();
  });

  it('after rotateDek: rows written under the old key generation still read back through the per-keyId DEK resolver', async () => {
    process.env.STMG_MASTER_KEY = randomBytes(32).toString('hex');
    const box = buildAdapter([], 'tree-rot');

    // Write the event while the active key is still the first generation (k1).
    const post = await box.invoke('post', ERASURE_PATH, reqOf('m-1', { body: {} }));
    expect(post.statusCode).toBe(201);
    expect(box.rows[0]?.payloadJson.startsWith('v1:k1:')).toBe(true);

    // Rotate keys: k2 becomes active, the old ledger row is still a k1 envelope.
    rotateDek('tree-rot');

    // Read back without rewriting: the resolver takes DEK k1 from the
    // envelope, so the old-generation row still reads back instead of 404.
    const get = await box.invoke('get', ERASURE_PATH, reqOf('m-1'));
    expect(get.statusCode).toBe(200);
    expect(bodyOf(get).request?.status).toBe('REQUESTED');
    expect(bodyOf(get).request?.memberId).toBe('m-1');

    // GET only reads: the ledger does not grow and the old row is untouched.
    expect(box.rows).toHaveLength(1);
    expect(box.rows[0]?.payloadJson.startsWith('v1:k1:')).toBe(true);
  });
});
