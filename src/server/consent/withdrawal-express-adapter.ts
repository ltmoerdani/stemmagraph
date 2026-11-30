/**
 * Express adapter for the withdrawal routes (S-115-ii-b-a).
 * It does one thing: map the Express req/res to WithdrawalRouteContext,
 * then delegate all logic to registerWithdrawalRoutes.
 * Prisma is injected via a parameter; there is no new connection here.
 */

import type { Request, RequestHandler, Response } from 'express';
import { resolveDekForKeyId, resolveDekOrNull, resolveTreeIdForMember, listMemberEventRows, encryptEventForWrite, type ErasureCryptoPrismaClient } from './erasure-crypto-wiring';
import {
  registerWithdrawalRoutes,
  type WithdrawalRouteHandler,
  type WithdrawalRouteResult,
  type WithdrawalRouter,
  type WithdrawalRouterDeps,
} from '../../lib/consent/withdrawal-router';
import type { WithdrawalEvent, WithdrawalEventType } from '../../lib/consent/withdrawal-tracking';

/** Withdrawal path, identical to the one used by withdrawal-router. */
const WITHDRAWAL_PATH = '/api/v1/members/:memberId/withdrawal';

/**
 * Minimal host required: an Express application or subrouter.
 * Handlers are variadic so the adapter can insert guard middleware
 * (authentication + authorization) before the route handler.
 */
export interface WithdrawalExpressHost {
  get(path: string, ...handlers: RequestHandler[]): unknown;
  post(path: string, ...handlers: RequestHandler[]): unknown;
  delete(path: string, ...handlers: RequestHandler[]): unknown;
}

/**
 * Minimal prisma shape for the Event ledger. Structural, so any prisma
 * client with event.findMany and event.create is accepted.
 * `familyMember` is REQUIRED (not optional): resolveTreeIdForMember always
 * calls findUnique, so a client without familyMember fails at runtime.
 * It used to be optional, which produced a structural type error at the
 * two resolveTreeIdForMember call sites.
 */
export interface WithdrawalPrismaClient {
  familyMember: ErasureCryptoPrismaClient['familyMember'];
  event: {
    findMany(args: {
      where: {
        type: { in: string[] };
      };
      orderBy: { createdAt: 'asc' };
    }): Promise<Array<{ type: string; payloadJson: string }>>;
    create(args: {
      data: {
        type: string;
        payloadJson: string;
        actorUserId?: string | null;
        familyTreeId?: string | null;
      };
    }): Promise<unknown>;
  };
}

/** Adapter options: the Express host plus an already-connected prisma client. */
export interface WithdrawalExpressAdapterOptions {
  app: WithdrawalExpressHost;
  prisma: WithdrawalPrismaClient;
  /**
   * Middleware run before the route handler (order preserved).
   * The withdrawal routes expose member-level compliance status, so the caller
   * MUST fill this with requireAuth + per-member authorization (the tree owner
   * or the data subject itself). Optional only for the legacy test harness.
   */
  authorize?: RequestHandler[];
}

interface WithdrawalExpressRequest extends Request {
  params: { memberId?: string } & Request['params'];
  /** Filled by server requireAuth; `user` is kept for the legacy test harness. */
  userId?: string;
  user?: { id?: string };
}

const WITHDRAWAL_EVENT_TYPES = ['request', 'extend', 'refuse', 'resolve'];

/** Map the router result to an HTTP response: payload for 200/201, else a code message. */
function sendResult(res: Response, result: WithdrawalRouteResult): void {
  if (result.code === 'get' || result.code === 'write') {
    res.status(result.status).json(result.payload);
    return;
  }
  res.status(result.status).json({ code: result.code, message: result.message });
}

/** Wrap a router handler into an Express RequestHandler. */
function toRequestHandler(handler: WithdrawalRouteHandler): RequestHandler {
  return (req, res) => {
    const withdrawalReq = req as WithdrawalExpressRequest;
    const ctx = {
      memberId: String(withdrawalReq.params.memberId ?? ''),
      // requireAuth fills req.userId; `user` is only the legacy path.
      userId: String(withdrawalReq.userId ?? withdrawalReq.user?.id ?? ''),
      body: withdrawalReq.body,
    };
    handler(ctx)
      .then((result) => sendResult(res, result))
      .catch(() => {
        res.status(500).json({ code: 'internal', message: 'internal failure' });
      });
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Normalize the actor: an empty string (the ctx.userId default when requireAuth
 * is not mounted) must not enter the actorUserId FK column, so it maps to null.
 */
function normalizeActorUserId(actorUserId: string | undefined): string | null {
  if (typeof actorUserId !== 'string') return null;
  const trimmed = actorUserId.trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * Parse ledger payloadJson into a WithdrawalEvent. memberId is stored
 * inside the payload for a contains filter, then stripped when read.
 */
function parseLedgerEvent(type: string, payloadJson: string): WithdrawalEvent {
  const parsed: unknown = JSON.parse(payloadJson);
  if (!isRecord(parsed)) {
    throw new Error('withdrawal ledger payloadJson is not an object');
  }
  const rest = parsed as Omit<Record<string, string>, "memberId">;
  return {
    type: type as WithdrawalEventType,
    at: String(rest.at ?? ''),
    ...(rest.dueAt === undefined ? {} : { dueAt: String(rest.dueAt) }),
    ...(rest.reason === undefined ? {} : { reason: String(rest.reason) }),
    ...(rest.complaintInfo === undefined ? {} : { complaintInfo: String(rest.complaintInfo) }),
  };
}

/**
 * Mount the three withdrawal routes on an Express application. The entry
 * router is still registerWithdrawalRoutes; the adapter only provides the
 * req/res bridge and the injected prisma-backed ledger deps.
 */
export function createWithdrawalExpressAdapter(options: WithdrawalExpressAdapterOptions): void {
  const { app, prisma } = options;

  const deps: WithdrawalRouterDeps = {
    listEvents: async (memberId) => {
      const rawRows = await prisma.event.findMany({
        where: {
          type: { in: WITHDRAWAL_EVENT_TYPES },
        },
        orderBy: { createdAt: 'asc' },
      });
      const treeId = await resolveTreeIdForMember(prisma, memberId);
      const key = treeId ? resolveDekOrNull(treeId) : null;
      // Since v423 slice 3b2: the per-keyId DEK resolver is passed when treeId
      // is available so rows with an older-generation keyId remain readable
      // after key rotation; when treeId is null, the old path is preserved.
      return listMemberEventRows(
        rawRows,
        key?.dek ?? null,
        key?.keyId ?? 'legacy',
        memberId,
        treeId ? resolveDekForKeyId(treeId) : undefined,
      ).map((row) => parseLedgerEvent(row.type, row.payloadJson));
    },
    appendEvent: async (memberId, event, actorUserId) => {
      // Controlled fail-open encryption: when the member's treeId does not
      // exist or resolving the DEK fails, the payload is passed through as
      // plaintext; when treeId is available, payloadJson is stored as an
      // encrypted envelope.
      const payloadObject = { ...event, memberId };
      let payloadJson = JSON.stringify(payloadObject);
      // treeId is used twice: the DEK for payload encryption and the
      // familyTreeId column in the Event ledger so the event is projected into
      // the admin/feed (ADR 0003: an event without familyTreeId does not appear
      // in the projection).
      let treeId: string | null = null;
      try {
        treeId = await resolveTreeIdForMember(prisma, memberId);
      } catch {
        treeId = null;
      }
      if (treeId !== null) {
        try {
          payloadJson = encryptEventForWrite(treeId, payloadObject).stored;
        } catch {
          payloadJson = JSON.stringify(payloadObject);
        }
      }
      // actorUserId is passed from WithdrawalRouteContext.userId so the
      // withdrawal ledger keeps an actor trace (not anonymous) for audit.
      await prisma.event.create({
        data: {
          type: event.type,
          payloadJson,
          familyTreeId: treeId,
          actorUserId: normalizeActorUserId(actorUserId),
        },
      });
    },
    now: () => new Date().toISOString(),
  };

  // Guard middleware (requireAuth + per-member authorization) wraps the
  // three routes; the order is preserved exactly as provided.
  const guards: RequestHandler[] = options.authorize ?? [];

  const router: WithdrawalRouter = {
    get: (_path, handler) => app.get(WITHDRAWAL_PATH, ...guards, toRequestHandler(handler)),
    post: (_path, handler) => app.post(WITHDRAWAL_PATH, ...guards, toRequestHandler(handler)),
    delete: (_path, handler) => app.delete(WITHDRAWAL_PATH, ...guards, toRequestHandler(handler)),
  };

  registerWithdrawalRoutes(router, deps);
}
