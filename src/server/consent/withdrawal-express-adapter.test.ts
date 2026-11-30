import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Request, RequestHandler, Response } from 'express';
import {
  extendWithdrawalWindow,
  recordWithdrawalRefusal,
  recordWithdrawalRequest,
  resolveWithdrawal,
  WITHDRAWAL_DUE_DAYS,
  type WithdrawalEvent,
} from '../../lib/consent/withdrawal-tracking';
import {
  createWithdrawalExpressAdapter,
  type WithdrawalExpressHost,
  type WithdrawalPrismaClient,
} from './withdrawal-express-adapter';

const T0 = '2026-09-17T00:00:00.000Z';
const T1 = '2026-09-18T00:00:00.000Z';
const WITHDRAWAL_PATH = '/api/v1/members/:memberId/withdrawal';

/** Fake req: just params, userId/user and body, enough to map through the adapter. */
interface FakeRequest {
  params: Record<string, string>;
  /** Filled in by the server requireAuth (main path). */
  userId?: string;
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
  const host: WithdrawalExpressHost = {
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

type FindManyArgs = Parameters<WithdrawalPrismaClient['event']['findMany']>[0];
type LedgerRow = { type: string; payloadJson: string; createdAt: Date };
type CreateData = Parameters<WithdrawalPrismaClient['event']['create']>[0]['data'];

/** In-memory prisma: filters by "type in" only (no contains), sorts by createdAt. */
function createMockPrisma(seed: LedgerRow[] = [], treeId: string | null = null) {
  const rows: LedgerRow[] = [...seed];
  const createArgs: CreateData[] = [];
  const findManyArgs: FindManyArgs[] = [];
  const prisma: WithdrawalPrismaClient = {
    familyMember: {
      findUnique: vi.fn(async () => (treeId ? { treeId } : null)),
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
        createArgs.push(args.data);
        rows.push({ type: args.data.type, payloadJson: args.data.payloadJson, createdAt: new Date() });
        return args.data;
      },
    },
  };
  return { prisma, rows, createArgs, findManyArgs };
}

/** Ledger row from the tracking event, with memberId baked into the payload. */
function mkRow(memberId: string, event: WithdrawalEvent, iso: string): LedgerRow {
  return {
    type: event.type,
    payloadJson: JSON.stringify({ ...event, memberId }),
    createdAt: new Date(iso),
  };
}

function seedPending(memberId = 'm-1'): LedgerRow[] {
  const request = recordWithdrawalRequest(T0);
  return [mkRow(memberId, request, T0)];
}

function buildAdapter(seed: LedgerRow[] = [], treeId: string | null = null) {
  const hostBox = createMockHost();
  const prismaBox = createMockPrisma(seed, treeId);
  createWithdrawalExpressAdapter({ app: hostBox.host, prisma: prismaBox.prisma });
  return { ...hostBox, ...prismaBox };
}

function reqOf(memberId = 'm-1', overrides: Partial<FakeRequest> = {}): FakeRequest {
  return { params: { memberId }, user: { id: 'u-9' }, body: {}, ...overrides };
}

interface StateBody {
  stage?: string;
  dueAt?: string | null;
  refusalReason?: string | null;
  complaintInfo?: string | null;
}

interface RespBody extends StateBody {
  code?: string;
  message?: string;
}

function bodyOf(res: FakeResponse): RespBody {
  return res.body as RespBody;
}

describe('createWithdrawalExpressAdapter', () => {
  it('registers the three withdrawal routes on the Express host', () => {
    const box = buildAdapter();
    expect(box.routes).toHaveLength(3);
    expect(box.routes.map((r) => r.method).sort()).toEqual(['delete', 'get', 'post']);
    expect(box.routes.every((r) => r.path === WITHDRAWAL_PATH)).toBe(true);
  });

  it('GET in the pending state answers 200 with a bare state payload, no code wrapper', async () => {
    const box = buildAdapter(seedPending());
    const res = await box.invoke('get', WITHDRAWAL_PATH, reqOf());
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res).stage).toBe('pending');
    expect(bodyOf(res).dueAt).not.toBeNull();
    expect(bodyOf(res).code).toBeUndefined();
  });

  it('POST action request on a new member answers 201 stage pending', async () => {
    const box = buildAdapter();
    const res = await box.invoke('post', WITHDRAWAL_PATH, reqOf('m-2', { body: { action: 'request' } }));
    expect(res.statusCode).toBe(201);
    expect(bodyOf(res).stage).toBe('pending');
    expect(box.rows).toHaveLength(1);
    expect(box.rows[0]?.type).toBe('request');
  });

  it('POST extend while pending lengthens dueAt and answers 200', async () => {
    const box = buildAdapter(seedPending());
    const res = await box.invoke('post', WITHDRAWAL_PATH, reqOf('m-1', { body: { action: 'extend', reason: 'volume data besar' } }));
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res).stage).toBe('pending');
    expect(box.rows).toHaveLength(2);
    expect(box.rows[1]?.type).toBe('extend');
    const extended = JSON.parse(box.rows[1]?.payloadJson ?? '{}') as { dueAt?: string };
    const originalDue = recordWithdrawalRequest(T0).dueAt;
    expect(bodyOf(res).dueAt).toBe(extended.dueAt);
    expect(bodyOf(res).dueAt).not.toBe(originalDue);
  });

  it('POST refuse while pending stores the reason and the complaint-rights info', async () => {
    const box = buildAdapter(seedPending());
    const res = await box.invoke('post', WITHDRAWAL_PATH, reqOf('m-1', {
      body: { action: 'refuse', reason: 'kewajiban hukum', complaintInfo: 'ajukan ke DPO via dpo@example.com' },
    }));
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res).stage).toBe('refused');
    expect(bodyOf(res).refusalReason).toBe('kewajiban hukum');
    expect(bodyOf(res).complaintInfo).toBe('ajukan ke DPO via dpo@example.com');
  });

  it('POST resolve while pending answers 200 stage resolved', async () => {
    const box = buildAdapter(seedPending());
    const res = await box.invoke('post', WITHDRAWAL_PATH, reqOf('m-1', { body: { action: 'resolve' } }));
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res).stage).toBe('resolved');
  });

  it('DELETE cancel on an active withdrawal behaves like resolve', async () => {
    const box = buildAdapter(seedPending());
    const res = await box.invoke('delete', WITHDRAWAL_PATH, reqOf('m-1'));
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res).stage).toBe('resolved');
    expect(box.rows).toHaveLength(2);
    expect(box.rows[1]?.type).toBe('resolve');
  });

  it('POST extend without a reason answers 400 invalid_body', async () => {
    const box = buildAdapter(seedPending());
    const res = await box.invoke('post', WITHDRAWAL_PATH, reqOf('m-1', { body: { action: 'extend' } }));
    expect(res.statusCode).toBe(400);
    expect(bodyOf(res).code).toBe('invalid_body');
    expect(typeof bodyOf(res).message).toBe('string');
  });

  it('a req without a memberId param maps to empty and answers 404', async () => {
    const box = buildAdapter();
    const res = await box.invoke('get', WITHDRAWAL_PATH, { params: {}, user: { id: 'u-9' } });
    expect(res.statusCode).toBe(404);
    expect(bodyOf(res).code).toBe('not_found');
  });

  it('POST request while already pending maps to 409 through mapWithdrawalError', async () => {
    const box = buildAdapter(seedPending());
    const res = await box.invoke('post', WITHDRAWAL_PATH, reqOf('m-1', { body: { action: 'request' } }));
    expect(res.statusCode).toBe(409);
    expect(bodyOf(res).code).toBe('WITHDRAWAL_INVALID_TRANSITION');
    expect(typeof bodyOf(res).message).toBe('string');
  });

  it('GET on a member with no events answers 404 not_found', async () => {
    const box = buildAdapter();
    const res = await box.invoke('get', WITHDRAWAL_PATH, reqOf('m-kosong'));
    expect(res.statusCode).toBe(404);
    expect(bodyOf(res).code).toBe('not_found');
  });

  it('replays events ordered by createdAt: request then extend yields a new dueAt', async () => {
    const request = recordWithdrawalRequest(T0);
    const extended = extendWithdrawalWindow(T1, 'perpanjangan', request.dueAt);
    const box = buildAdapter([mkRow('m-1', extended, T1), mkRow('m-1', request, T0)]);
    expect(box.findManyArgs).toHaveLength(0);
    const res = await box.invoke('get', WITHDRAWAL_PATH, reqOf('m-1'));
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res).stage).toBe('pending');
    expect(bodyOf(res).dueAt).toBe(extended.dueAt);
    expect(box.findManyArgs[0]?.orderBy).toEqual({ createdAt: 'asc' });
  });

  it('sendResult memetakan kode: error berbentuk code+message, sukses payload polos', async () => {
    const box = buildAdapter(seedPending());
    const error = await box.invoke('get', WITHDRAWAL_PATH, reqOf('m-tidak-ada'));
    expect(error.statusCode).toBe(404);
    expect(Object.keys(bodyOf(error)).sort()).toEqual(['code', 'message']);
    const ok = await box.invoke('post', WITHDRAWAL_PATH, reqOf('m-1', { body: { action: 'resolve' } }));
    expect(ok.statusCode).toBe(200);
    expect(Object.keys(bodyOf(ok))).toContain('stage');
    expect(bodyOf(ok).code).toBeUndefined();
  });

  it('the tracking due-days constant is still 30 days (GDPR Art. 12(3))', () => {
    expect(WITHDRAWAL_DUE_DAYS).toBe(30);
    expect(resolveWithdrawal(T1).type).toBe('resolve');
    expect(recordWithdrawalRefusal('alasan', 'info').complaintInfo).toBe('info');
  });

  it('actorUserId: the event author userId comes from ctx (req.user.id) and is stored in the ledger', async () => {
    const box = buildAdapter();
    const res = await box.invoke('post', WITHDRAWAL_PATH, reqOf('m-2', { body: { action: 'request' } }));
    expect(res.statusCode).toBe(201);
    expect(box.createArgs).toHaveLength(1);
    expect(box.createArgs[0]?.actorUserId).toBe('u-9');
  });

  it('actorUserId: the requireAuth path uses req.userId', async () => {
    const box = buildAdapter();
    const res = await box.invoke('post', WITHDRAWAL_PATH, {
      params: { memberId: 'm-2' },
      userId: 'u-req',
      body: { action: 'request' },
    });
    expect(res.statusCode).toBe(201);
    expect(box.createArgs[0]?.actorUserId).toBe('u-req');
  });

  it('actorUserId: a request without a user identity stores null, not an empty string', async () => {
    const box = buildAdapter();
    const res = await box.invoke('post', WITHDRAWAL_PATH, { params: { memberId: 'm-2' }, body: {} });
    expect(res.statusCode).toBe(201);
    expect(box.createArgs[0]?.actorUserId).toBeNull();
  });
});

describe('createWithdrawalExpressAdapter crypto wiring', () => {
  let keyDir = '';
  let originalMaster: string | undefined;

  beforeEach(() => {
    keyDir = mkdtempSync(join(tmpdir(), 'stmg-withdrawal-adapter-'));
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

  it('POST request with keys available: payloadJson is stored as a v1: envelope and reads back stage pending', async () => {
    process.env.STMG_MASTER_KEY = randomBytes(32).toString('hex');
    const box = buildAdapter([], 'tree-wd');
    const res = await box.invoke('post', WITHDRAWAL_PATH, reqOf('m-2', { body: { action: 'request' } }));
    expect(res.statusCode).toBe(201);
    expect(bodyOf(res).stage).toBe('pending');
    expect(box.rows).toHaveLength(1);
    expect(box.rows[0]?.payloadJson.startsWith('v1:')).toBe(true);
    // The actor is still recorded even when the payload is encrypted.
    expect(box.createArgs[0]?.actorUserId).toBe('u-9');

    const get = await box.invoke('get', WITHDRAWAL_PATH, reqOf('m-2'));
    expect(get.statusCode).toBe(200);
    expect(bodyOf(get).stage).toBe('pending');
    expect(get.body).toHaveProperty('dueAt');
  });

  it('legacy path with a null treeId: writes plaintext and still reads back', async () => {
    const box = buildAdapter([], null);
    const res = await box.invoke('post', WITHDRAWAL_PATH, reqOf('m-2', { body: { action: 'request' } }));
    expect(res.statusCode).toBe(201);
    expect(box.rows[0]?.payloadJson.startsWith('v1:')).toBe(false);
    const parsed = JSON.parse(box.rows[0]?.payloadJson ?? '{}') as { memberId?: string };
    expect(parsed.memberId).toBe('m-2');

    const get = await box.invoke('get', WITHDRAWAL_PATH, reqOf('m-2'));
    expect(get.statusCode).toBe(200);
    expect(bodyOf(get).stage).toBe('pending');
  });

  it('GET query is per-type without payloadJson contains', async () => {
    const box = buildAdapter(seedPending());
    await box.invoke('get', WITHDRAWAL_PATH, reqOf('m-1'));
    expect(box.findManyArgs).toHaveLength(1);
    expect(box.findManyArgs[0]?.where).not.toHaveProperty('payloadJson');
    expect(box.findManyArgs[0]?.orderBy).toEqual({ createdAt: 'asc' });
  });
});
