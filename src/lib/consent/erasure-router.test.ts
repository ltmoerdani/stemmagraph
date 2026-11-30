import { describe, expect, it } from 'vitest';
import {
  ERASURE_DUE_DAYS,
  buildErasureCancelEvent,
  buildErasureRequestEvent,
  type ErasureRouteRow,
} from './erasure-routes';
import {
  registerErasureRoutes,
  type ErasureRouteContext,
  type ErasureRouteHandler,
  type ErasureRouteResult,
  type ErasureRouter,
} from './erasure-router';
import type { ErasureEventRow } from './erasure-wiring';
import { NotFoundError } from '../adapters/types';

const T0 = '2026-09-17T00:00:00.000Z';
const T1 = '2026-09-18T00:00:00.000Z';
const PATH = '/api/v1/members/:memberId/erasure';

/** Tiny mock router: keeps registered handlers and exposes an invoke helper. */
type RegisteredRoute = {
  method: 'get' | 'post' | 'delete';
  path: string;
  handler: ErasureRouteHandler;
};

function createMockRouter() {
  const routes: RegisteredRoute[] = [];
  const router: ErasureRouter = {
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
    callCtx: ErasureRouteContext,
  ): Promise<ErasureRouteResult> {
    return find(method, path).handler(callCtx);
  }
  return { router, routes, find, invoke };
}

/** In-memory deps: ledger per memberId, with no IO at all. */
function createMockDeps(seed: ErasureEventRow[] = [], seedMemberId = 'm-1') {
  const byMember = new Map<string, ErasureEventRow[]>();
  byMember.set(seedMemberId, [...seed]);
  return {
    listEvents: async (memberId: string): Promise<ErasureEventRow[]> => {
      const rows = byMember.get(memberId);
      if (!rows) {
        throw new NotFoundError(`member ${memberId} not found`);
      }
      return rows;
    },
    appendEvent: async (row: ErasureEventRow): Promise<void> => {
      byMember.get(seedMemberId)?.push(row);
    },
    ledger: byMember.get(seedMemberId) as ErasureEventRow[],
  };
}

function requestRow(memberId = 'm-1'): ErasureEventRow {
  return buildErasureRequestEvent(memberId, T0);
}

function completedRow(): ErasureEventRow {
  return { type: 'erasure.completed', payloadJson: JSON.stringify({ completedAt: T1 }) };
}

function corruptRow(): ErasureEventRow {
  return { type: 'erasure.requested', payloadJson: 'bukan-json' };
}

function callCtx(overrides: Partial<ErasureRouteContext> = {}): ErasureRouteContext {
  return { memberId: 'm-1', userId: 'u-1', body: undefined, ...overrides };
}

function setupHarness(seed: ErasureEventRow[] = []) {
  const mock = createMockRouter();
  const deps = createMockDeps(seed);
  registerErasureRoutes(mock.router, deps);
  return { ...mock, deps };
}

describe('erasure route registration', () => {
  it('registers exactly 3 routes on the same path', () => {
    const { routes } = setupHarness();
    expect(routes).toHaveLength(3);
    expect(routes.map((r) => r.method).sort()).toEqual(['delete', 'get', 'post']);
    expect(routes.every((r) => r.path === PATH)).toBe(true);
  });

  it('invoking an unregistered path throws an error', async () => {
    const { invoke } = setupHarness();
    await expect(
      invoke('delete', '/api/v1/other/erasure', callCtx()),
    ).rejects.toThrow('route not registered');
  });
});

describe('POST action request path', () => {
  it('an empty body means request: 201 write with status REQUESTED', async () => {
    const { invoke } = setupHarness();
    const result = await invoke('post', PATH, callCtx({ body: { note: 'hapus' } }));
    expect(result.status).toBe(201);
    expect(result.code).toBe('write');
    if (result.code === 'write' && 'request' in result.payload) {
      expect(result.payload.request.status).toBe('REQUESTED');
      expect(result.payload.request.memberId).toBe('m-1');
    }
  });

  it('dueAt in the payload is exactly requestedAt + 30 days', async () => {
    const { invoke } = setupHarness();
    const result = await invoke('post', PATH, callCtx());
    expect(result.code).toBe('write');
    if (result.code === 'write' && 'request' in result.payload) {
      const expected = new Date(
        Date.parse(result.payload.request.requestedAt) + ERASURE_DUE_DAYS * 24 * 60 * 60 * 1000,
      ).toISOString();
      expect(result.payload.request.dueAt).toBe(expected);
    }
  });

  it('an erasure.requested event is appended to the ledger', async () => {
    const { invoke, deps } = setupHarness();
    await invoke('post', PATH, callCtx());
    expect(deps.ledger).toHaveLength(1);
    expect(deps.ledger[0]?.type).toBe('erasure.requested');
    const payload = JSON.parse(deps.ledger[0]?.payloadJson ?? '{}') as Record<string, unknown>;
    expect(payload.memberId).toBe('m-1');
  });

  it('empty memberId: 400 invalid_body from planErasureRequest validation', async () => {
    const { invoke } = setupHarness();
    const result = await invoke('post', PATH, callCtx({ memberId: '' }));
    expect(result.status).toBe(400);
    expect(result.code).toBe('invalid_body');
    if (result.code === 'invalid_body') {
      expect(result.message).toContain('memberId is required');
    }
  });

  it('ledger holding a corrupt payload: write replay yields 409 ERASURE_CONFLICT', async () => {
    const { invoke } = setupHarness([corruptRow()]);
    const result = await invoke('post', PATH, callCtx());
    expect(result.status).toBe(409);
    expect(result.code).toBe('write');
    if (result.code === 'write') {
      expect((result.payload as { code: string }).code).toBe('ERASURE_CONFLICT');
    }
  });

  it('listEvents fails with a generic error: 400 invalid_body per the mapErasureError contract', async () => {
    const mock = createMockRouter();
    registerErasureRoutes(mock.router, {
      listEvents: async () => {
        throw new Error('ledger connection dropped');
      },
      appendEvent: async () => undefined,
    });
    const result = await mock.invoke('post', PATH, callCtx());
    expect(result.status).toBe(400);
    expect(result.code).toBe('invalid_body');
    if (result.code === 'invalid_body') {
      expect(result.message).toContain('ledger connection dropped');
    }
  });

  it('listEvents throws a non-Error value: 500 internal', async () => {
    const mock = createMockRouter();
    registerErasureRoutes(mock.router, {
      listEvents: async () => {
        throw 'gangguan non-Error';
      },
      appendEvent: async () => undefined,
    });
    const result = await mock.invoke('post', PATH, callCtx());
    expect(result.status).toBe(500);
    expect(result.code).toBe('internal');
  });
});

describe('valid cancel via POST body and DELETE', () => {
  it('POST { action: cancel } over REQUESTED: 200 write CANCELLED', async () => {
    const { invoke, deps } = setupHarness([requestRow()]);
    const result = await invoke('post', PATH, callCtx({ body: { action: 'cancel' } }));
    expect(result.status).toBe(200);
    expect(result.code).toBe('write');
    if (result.code === 'write' && 'request' in result.payload) {
      expect(result.payload.request.status).toBe('CANCELLED');
    }
    expect(deps.ledger).toHaveLength(2);
    expect(deps.ledger[1]?.type).toBe('erasure.cancelled');
  });

  it('DELETE over REQUESTED: 200 write CANCELLED', async () => {
    const { invoke } = setupHarness([requestRow()]);
    const result = await invoke('delete', PATH, callCtx());
    expect(result.status).toBe(200);
    expect(result.code).toBe('write');
    if (result.code === 'write' && 'request' in result.payload) {
      expect(result.payload.request.status).toBe('CANCELLED');
      expect(result.payload.request.cancelledAt).toBeTruthy();
    }
  });

  it('DELETE twice: the second cancel is rejected 409 because the status is already CANCELLED', async () => {
    const { invoke } = setupHarness([requestRow()]);
    await invoke('delete', PATH, callCtx());
    const second = await invoke('delete', PATH, callCtx());
    expect(second.status).toBe(409);
    expect(second.code).toBe('ERASURE_CONFLICT');
    if (second.code === 'ERASURE_CONFLICT') {
      expect(second.message.length).toBeGreaterThan(0);
    }
  });
});

describe('invalid cancel: not-found and conflict', () => {
  it('POST cancel with an empty ledger: 404 not_found from decideErasureCancel', async () => {
    const { invoke } = setupHarness();
    const result = await invoke('post', PATH, callCtx({ body: { action: 'cancel' } }));
    expect(result.status).toBe(404);
    expect(result.code).toBe('not_found');
    if (result.code === 'not_found') {
      expect(result.message).toBe('erasure request not found');
    }
  });

  it('DELETE when already COMPLETED: 409 ERASURE_CONFLICT from decideErasureCancel', async () => {
    const { invoke } = setupHarness([requestRow(), completedRow()]);
    const result = await invoke('delete', PATH, callCtx());
    expect(result.status).toBe(409);
    expect(result.code).toBe('ERASURE_CONFLICT');
    if (result.code === 'ERASURE_CONFLICT') {
      expect(result.message).toContain('COMPLETED');
    }
  });
});

describe('GET summarize state', () => {
  it('GET without events: 404 not_found', async () => {
    const { invoke } = setupHarness();
    const result = await invoke('get', PATH, callCtx());
    expect(result.status).toBe(404);
    expect(result.code).toBe('not_found');
  });

  it('GET with a request event: 200 get and REQUESTED state', async () => {
    const { invoke } = setupHarness([requestRow()]);
    const result = await invoke('get', PATH, callCtx());
    expect(result.status).toBe(200);
    expect(result.code).toBe('get');
    if (result.code === 'get') {
      expect(result.payload.status).toBe(200);
      if ('request' in result.payload) {
        expect(result.payload.request.status).toBe('REQUESTED');
        expect(result.payload.request.dueAt).toBeTruthy();
      }
    }
  });

  it('GET with a corrupt payload: 409 ERASURE_CONFLICT via toConflict', async () => {
    const { invoke } = setupHarness([corruptRow()]);
    const result = await invoke('get', PATH, callCtx());
    expect(result.status).toBe(409);
    expect(result.code).toBe('ERASURE_CONFLICT');
    if (result.code === 'ERASURE_CONFLICT') {
      expect(result.message.length).toBeGreaterThan(0);
    }
  });

  it('GET when the member is absent from the ledger: NotFoundError mapped to 404', async () => {
    const { invoke } = setupHarness();
    const result = await invoke('get', PATH, callCtx({ memberId: 'm-404' }));
    expect(result.status).toBe(404);
    expect(result.code).toBe('not_found');
    if (result.code === 'not_found') {
      expect(result.message).toContain('m-404');
    }
  });
});

describe('deadline constant and cancel event', () => {
  it('ERASURE_DUE_DAYS has the value 30 per PDP Law and GDPR', () => {
    expect(ERASURE_DUE_DAYS).toBe(30);
  });

  it('buildErasureCancelEvent produces a cancelledAt payload matching nowIso', () => {
    const base = buildErasureCancelEvent('m-9', T1);
    const row: ErasureRouteRow = {
      type: base.type,
      payloadJson: base.payloadJson,
      createdAt: new Date(T1),
    };
    expect(row.type).toBe('erasure.cancelled');
    const payload = JSON.parse(row.payloadJson) as Record<string, unknown>;
    expect(payload.memberId).toBe('m-9');
    expect(payload.cancelledAt).toBe(T1);
  });
});
