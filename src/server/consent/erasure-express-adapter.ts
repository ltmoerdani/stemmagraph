/**
 * Express adapter for the erasure routes (S-09b-vi-ii-a).
 * It does one thing: map the Express req/res to ErasureRouteContext,
 * then delegate all logic to registerErasureRoutes.
 * Prisma is injected via a parameter; there is no new connection here.
 * GOAL v421 SLICE 2: after prisma.event.create succeeds in appendEvent,
 * owner notification emission runs fire-and-log (an emission failure must
 * not fail appendEvent or the route response).
 */

import type { Request, RequestHandler, Response } from 'express';
import {
  encryptEventForWrite,
  listMemberEventRows,
  resolveDekForKeyId,
  resolveDekOrNull,
  resolveTreeIdForMember,
} from './erasure-crypto-wiring';
import {
  registerErasureRoutes,
  type ErasureRouteHandler,
  type ErasureRouteResult,
  type ErasureRouter,
  type ErasureRouterDeps,
} from '../../lib/consent/erasure-router';
import type { ErasureEventType } from '../../lib/consent/erasure-wiring';
import {
  emitErasureOwnerNotifications,
  erasureMemberIdFromPayload,
  type ErasureNotificationPrismaClient,
} from './erasure-notify-wiring';

/** Erasure path, identical to the one used by erasure-router. */
const ERASURE_PATH = '/api/v1/members/:memberId/erasure';

/**
 * Minimal host required: an Express application or subrouter.
 * Handlers are variadic so the adapter can insert guard middleware
 * (authentication + authorization) before the route handler.
 */
export interface ErasureExpressHost {
  get(path: string, ...handlers: RequestHandler[]): unknown;
  post(path: string, ...handlers: RequestHandler[]): unknown;
  delete(path: string, ...handlers: RequestHandler[]): unknown;
}

/**
 * Minimal prisma shape for the Event ledger and notification emission.
 * Structural, so any prisma client that has these models is accepted.
 */
export interface ErasurePrismaClient extends ErasureNotificationPrismaClient {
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
export interface ErasureExpressAdapterOptions {
  app: ErasureExpressHost;
  prisma: ErasurePrismaClient;
  /**
   * Middleware run before the route handler (order preserved).
   * The erasure routes write/read member-level PII, so the caller MUST
   * fill this with requireAuth + per-member authorization (the tree owner
   * or the data subject itself). Without middleware the routes stay mounted
   * open; the field is optional only for the legacy test harness.
   */
  authorize?: RequestHandler[];
}

interface ErasureExpressRequest extends Request {
  params: { memberId?: string } & Request['params'];
  /** Filled by server requireAuth; `user` is kept for the legacy test harness. */
  userId?: string;
  user?: { id?: string };
}

/** Map the router result to an HTTP response: payload for 200/201, else a code message. */
function sendResult(res: Response, result: ErasureRouteResult): void {
  if (result.code === 'get' || result.code === 'write') {
    res.status(result.status).json(result.payload);
    return;
  }
  res.status(result.status).json({ code: result.code, message: result.message });
}

/** Wrap a router handler into an Express RequestHandler. */
function toRequestHandler(handler: ErasureRouteHandler): RequestHandler {
  return (req, res) => {
    const erasureReq = req as ErasureExpressRequest;
    const ctx = {
      memberId: String(erasureReq.params.memberId ?? ''),
      // requireAuth fills req.userId; `user` is only the legacy path.
      userId: String(erasureReq.userId ?? erasureReq.user?.id ?? ''),
      body: erasureReq.body,
    };
    handler(ctx)
      .then((result) => sendResult(res, result))
      .catch(() => {
        res.status(500).json({ code: 'internal', message: 'internal failure' });
      });
  };
}

/**
 * Mount the three erasure routes on an Express application. The entry
 * router is still registerErasureRoutes; the adapter only provides the
 * req/res bridge and the injected prisma-backed ledger deps.
 */
export function createErasureExpressAdapter(options: ErasureExpressAdapterOptions): void {
  const { app, prisma } = options;

  const deps: ErasureRouterDeps = {
    listEvents: async (memberId) => {
      const rawRows = await prisma.event.findMany({
        where: {
          type: {
            in: ['erasure.requested', 'erasure.completed', 'erasure.cancelled'],
          },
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
      ).map((row) => ({
        type: row.type as ErasureEventType,
        payloadJson: row.payloadJson,
      }));
    },
    appendEvent: async (row, ctxExtra) => {
      // Controlled fail-open encryption: when the member's treeId does not
      // exist or resolving the DEK fails (including a payload that is not
      // valid JSON), the payload is passed through as plaintext; when treeId
      // is available, payloadJson is stored as an encrypted envelope.
      const payloadMemberId = erasureMemberIdFromPayload(
        row.payloadJson,
        ctxExtra?.memberId ?? '',
      );
      // treeId is used twice: the DEK for payload encryption and the
      // familyTreeId column in the Event ledger (ADR 0003: an event without
      // a tree is not projected into the admin/activity feed).
      let treeId: string | null = null;
      try {
        treeId = await resolveTreeIdForMember(prisma, payloadMemberId);
      } catch {
        treeId = null;
      }
      let payloadJson = row.payloadJson;
      if (treeId !== null) {
        try {
          const parsedPayload: unknown = JSON.parse(row.payloadJson);
          payloadJson = encryptEventForWrite(treeId, parsedPayload).stored;
        } catch {
          payloadJson = row.payloadJson;
        }
      }
      await prisma.event.create({
        data: {
          type: row.type,
          payloadJson,
          actorUserId: ctxExtra?.userId ? ctxExtra.userId : null,
          familyTreeId: treeId,
        },
      });

      // Owner notification emission is fire-and-log: every failure is
      // swallowed inside emitErasureOwnerNotifications, so the route response
      // and the ledger still succeed even if emission fails. The memberId from
      // the original payload is used as is, encrypted or not.
      await emitErasureOwnerNotifications({
        prisma,
        memberId: payloadMemberId,
        eventType: row.type,
        actorUserId: ctxExtra?.userId ?? '',
        evidence: new Date().toISOString(),
      });
    },
  };

  // Guard middleware (requireAuth + per-member authorization) wraps the
  // three routes; the order is preserved exactly as provided.
  const guards: RequestHandler[] = options.authorize ?? [];

  const router: ErasureRouter = {
    get: (_path, handler) => app.get(ERASURE_PATH, ...guards, toRequestHandler(handler)),
    post: (_path, handler) => app.post(ERASURE_PATH, ...guards, toRequestHandler(handler)),
    delete: (_path, handler) => app.delete(ERASURE_PATH, ...guards, toRequestHandler(handler)),
  };

  registerErasureRoutes(router, deps);
}
