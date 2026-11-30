import { describe, expect, it } from 'vitest';
import {
  registerWithdrawalRoutes,
  type WithdrawalEvent,
  type WithdrawalRouteContext,
  type WithdrawalRouteHandler,
  type WithdrawalRouteResult,
  type WithdrawalRouter,
} from './withdrawal-router';

const T0 = '2026-09-17T00:00:00.000Z';
const T1 = '2026-09-18T00:00:00.000Z';
const PATH = '/api/v1/members/:memberId/withdrawal';

/** Tiny mock router: keeps registered handlers and exposes an invoke helper. */
type RegisteredRoute = {
  method: 'get' | 'post' | 'delete';
  path: string;
  handler: WithdrawalRouteHandler;
};

function createMockRouter() {
  const routes: RegisteredRoute[] = [];
  const router: WithdrawalRouter = {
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
  function find(method: RegisteredRoute['method'], path: string): RegisteredRoute {
    const route = routes.find((r) => r.method === method && r.path === path);
    if (!route) {
      throw new Error(`route not registered: ${method} ${path}`);
    }
    return route;
  }
  async function invoke(
    method: RegisteredRoute['method'],
    path: string,
    callCtx: WithdrawalRouteContext,
  ): Promise<WithdrawalRouteResult> {
    return find(method, path).handler(callCtx);
  }
  return { router, routes, find, invoke };
}

/** In-memory deps: ledger event per memberId, with no IO at all. */
function createMockDeps(seed: WithdrawalEvent[] = [], seedMemberId = 'm-1', nowIso = T1) {
  const byMember = new Map<string, WithdrawalEvent[]>();
  byMember.set(seedMemberId, [...seed]);
  return {
    listEvents: async (memberId: string): Promise<WithdrawalEvent[]> => {
      const rows = byMember.get(memberId);
      if (!rows) {
        throw new Error(`member ${memberId} not found in ledger`);
      }
      return rows;
    },
    appendEvent: async (memberId: string, event: WithdrawalEvent): Promise<void> => {
      byMember.get(memberId)?.push(event);
    },
    now: () => nowIso,
    ledger: byMember.get(seedMemberId) as WithdrawalEvent[],
  };
}

function callCtx(overrides: Partial<WithdrawalRouteContext> = {}): WithdrawalRouteContext {
  return { memberId: 'm-1', userId: 'u-1', body: undefined, ...overrides };
}

function setupHarness(seed: WithdrawalEvent[] = [], nowIso = T1) {
  const mock = createMockRouter();
  const deps = createMockDeps(seed, 'm-1', nowIso);
  registerWithdrawalRoutes(mock.router, deps);
  return { ...mock, deps };
}

describe('withdrawal route registration', () => {
  it('registers exactly 3 routes on the same path', () => {
    const { routes } = setupHarness();
    expect(routes).toHaveLength(3);
    expect(routes.map((r) => r.method).sort()).toEqual(['delete', 'get', 'post']);
    expect(routes.every((r) => r.path === PATH)).toBe(true);
  });

  it('invoking an unregistered path throws an error', async () => {
    const { invoke } = setupHarness();
    await expect(
      invoke('delete', '/api/v1/other/withdrawal', callCtx()),
    ).rejects.toThrow('route not registered');
  });
});

describe('POST action request', () => {
  it('valid POST request: 201 write with pending stage', async () => {
    const { invoke } = setupHarness();
    const result = await invoke('post', PATH, callCtx());
    expect(result.status).toBe(201);
    expect(result.code).toBe('write');
    if (result.code === 'write') {
      expect(result.payload.stage).toBe('pending');
      expect(result.payload.requestedAt).toBe(T1);
      expect(result.payload.dueAt).toBeTruthy();
    }
  });

  it('POST invalid body (extend without reason): 400 invalid_body', async () => {
    const { invoke } = setupHarness();
    const result = await invoke('post', PATH, callCtx({ body: { action: 'extend' } }));
    expect(result.status).toBe(400);
    expect(result.code).toBe('invalid_body');
  });

  it('POST request while pending: 409 WITHDRAWAL_INVALID_TRANSITION', async () => {
    const { invoke } = setupHarness([{ type: 'request', at: T0, dueAt: T1 }]);
    const result = await invoke('post', PATH, callCtx());
    expect(result.status).toBe(409);
    expect(result.code).toBe('WITHDRAWAL_INVALID_TRANSITION');
    if (result.code === 'WITHDRAWAL_INVALID_TRANSITION') {
      expect(result.message).toContain('pending');
    }
  });
});

describe('GET replay state', () => {
  it('GET without events: 404 not_found', async () => {
    const { invoke } = setupHarness();
    const result = await invoke('get', PATH, callCtx());
    expect(result.status).toBe(404);
    expect(result.code).toBe('not_found');
  });

  it('GET with a request event: 200 get and pending state', async () => {
    const { invoke } = setupHarness([{ type: 'request', at: T0, dueAt: T1 }]);
    const result = await invoke('get', PATH, callCtx());
    expect(result.status).toBe(200);
    expect(result.code).toBe('get');
    if (result.code === 'get') {
      expect(result.payload.stage).toBe('pending');
      expect(result.payload.requestedAt).toBe(T0);
      expect(result.payload.dueAt).toBe(T1);
    }
  });
});

describe('POST action extend', () => {
  it('extend while pending: 200 write and dueAt shifts by +30 days', async () => {
    const { invoke } = setupHarness([{ type: 'request', at: T0, dueAt: T1 }]);
    const result = await invoke('post', PATH, callCtx({ body: { action: 'extend', reason: 'dokumen tambahan' } }));
    expect(result.status).toBe(200);
    expect(result.code).toBe('write');
    if (result.code === 'write') {
      const expected = new Date(Date.parse(T1) + 30 * 24 * 60 * 60 * 1000).toISOString();
      expect(result.payload.dueAt).toBe(expected);
    }
  });

  it('extend while stage none: 409 WITHDRAWAL_INVALID_TRANSITION', async () => {
    const { invoke } = setupHarness();
    const result = await invoke('post', PATH, callCtx({ body: { action: 'extend', reason: 'x' } }));
    expect(result.status).toBe(409);
    expect(result.code).toBe('WITHDRAWAL_INVALID_TRANSITION');
  });
});

describe('POST action refuse', () => {
  it('refuse must carry complaintInfo: without it 400 invalid_body', async () => {
    const { invoke } = setupHarness([{ type: 'request', at: T0, dueAt: T1 }]);
    const result = await invoke('post', PATH, callCtx({ body: { action: 'refuse', reason: 'incomplete' } }));
    expect(result.status).toBe(400);
    expect(result.code).toBe('invalid_body');
  });

  it('valid refuse: 200 write with refused stage and stored complaintInfo', async () => {
    const { invoke } = setupHarness([{ type: 'request', at: T0, dueAt: T1 }]);
    const result = await invoke(
      'post',
      PATH,
      callCtx({ body: { action: 'refuse', reason: 'data not identifiable', complaintInfo: 'contact DPA' } }),
    );
    expect(result.status).toBe(200);
    expect(result.code).toBe('write');
    if (result.code === 'write') {
      expect(result.payload.stage).toBe('refused');
      expect(result.payload.refusalReason).toBe('data not identifiable');
      expect(result.payload.complaintInfo).toBe('contact DPA');
    }
  });
});

describe('POST action resolve and DELETE', () => {
  it('resolve while pending: 200 write with resolved stage', async () => {
    const { invoke } = setupHarness([{ type: 'request', at: T0, dueAt: T1 }]);
    const result = await invoke('post', PATH, callCtx({ body: { action: 'resolve' } }));
    expect(result.status).toBe(200);
    expect(result.code).toBe('write');
    if (result.code === 'write') {
      expect(result.payload.stage).toBe('resolved');
    }
  });

  it('resolve while stage none: 404 not_found', async () => {
    const { invoke } = setupHarness();
    const result = await invoke('post', PATH, callCtx({ body: { action: 'resolve' } }));
    expect(result.status).toBe(404);
    expect(result.code).toBe('not_found');
  });

  it('DELETE on a resolved withdrawal: 409 WITHDRAWAL_CONFLICT', async () => {
    const { invoke } = setupHarness([
      { type: 'request', at: T0, dueAt: T1 },
      { type: 'resolve', at: T1 },
    ]);
    const result = await invoke('delete', PATH, callCtx());
    expect(result.status).toBe(409);
    expect(result.code).toBe('WITHDRAWAL_CONFLICT');
    if (result.code === 'WITHDRAWAL_CONFLICT') {
      expect(result.message).toContain('resolved');
    }
  });
});

describe('deps failures', () => {
  it('listEvents throws a generic error: 500 internal', async () => {
    const mock = createMockRouter();
    registerWithdrawalRoutes(mock.router, {
      listEvents: async () => {
        throw new Error('ledger connection dropped');
      },
      appendEvent: async () => undefined,
      now: () => T1,
    });
    const result = await mock.invoke('get', PATH, callCtx());
    expect(result.status).toBe(500);
    expect(result.code).toBe('internal');
    if (result.code === 'internal') {
      expect(result.message).toContain('ledger connection dropped');
    }
  });
});

describe('withdrawal ledger actor', () => {
  it('route context userId is forwarded to appendEvent as the third argument', async () => {
    const mock = createMockRouter();
    const seen: Array<string | undefined> = [];
    registerWithdrawalRoutes(mock.router, {
      listEvents: async () => [],
      appendEvent: async (_memberId: string, _event: WithdrawalEvent, actorUserId?: string) => {
        seen.push(actorUserId);
      },
      now: () => T1,
    });

    await mock.invoke('post', PATH, callCtx({ userId: 'u-aktor' }));

    expect(seen).toEqual(['u-aktor']);
  });
});
