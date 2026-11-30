/**
 * Shared erasure notification emission helpers for the IO layer (GOAL v421, SLICE 2).
 * Binds the pure module src/lib/events/erasure-notification-wiring.ts to the
 * structural prisma: resolve the member for treeId, resolve active tree owners
 * (activeTreeOwnerIds pattern), project drafts via projectErasureNotifications,
 * then idempotent createMany. The whole emission block is fire-and-log: a
 * try/catch that only console.errors, a failure never throws to the route or
 * appendEvent. Prisma is injected; there is no import of server/index.ts. No em dashes.
 */

import {
  erasureNotifyActionFromEvent,
  projectErasureNotifications,
} from '../../lib/events/erasure-notification-wiring';

/** Minimal prisma shape for erasure notification emission. Structural, injected. */
export interface ErasureNotificationPrismaClient {
  familyMember: {
    findUnique(args: {
      where: { id: string };
      select?: { treeId?: boolean };
    }): Promise<{ treeId?: string } | null>;
  };
  treeMember: {
    findMany(args: {
      where: { treeId: string; role: string };
      select: { user: { select: { id: boolean; status: boolean } } };
    }): Promise<Array<{ user: { id: string; status: string } }>>;
  };
  notification: {
    findFirst(args: {
      where: {
        userId: string;
        type: string;
        payloadJson: { contains: string };
      };
    }): Promise<unknown>;
    createMany(args: {
      data: Array<{ userId: string; type: string; payloadJson: string }>;
    }): Promise<unknown>;
  };
}

/** Emission parameters: the prisma client plus the erasure event facts just recorded. */
export interface EmitErasureOwnerNotificationsOptions {
  prisma: ErasureNotificationPrismaClient;
  /** The member who is the subject of the erasure, taken from the event payloadJson. */
  memberId: string;
  /** Source ledger event type, for example erasure.requested or erasure.purged. */
  eventType: string;
  /** Account that recorded the event; it does not receive a notification. Empty means system. */
  actorUserId: string;
  /** Idempotency evidence: ISO timestamp when the event append succeeded. */
  evidence: string;
}

/**
 * Fire-and-log owner notification emission after one erasure event appends successfully.
 * Order: familyMember.findUnique for treeId, treeMember.findMany role owner
 * active (activeTreeOwnerIds pattern), project drafts per non-actor owner, guard
 * idempotency findFirst per owner with payloadJson contains evidence, then
 * createMany for drafts that do not exist yet. Everything is inside one try/catch
 * that only console.errors, so any failure never fails the caller.
 */
export async function emitErasureOwnerNotifications(
  options: EmitErasureOwnerNotificationsOptions,
): Promise<void> {
  try {
    const { prisma, memberId, eventType, actorUserId, evidence } = options;
    if (!memberId) {
      return;
    }

    const member = await prisma.familyMember.findUnique({
      where: { id: memberId },
      select: { treeId: true },
    });
    if (member === null || !member.treeId) {
      return;
    }

    const ownerRows = await prisma.treeMember.findMany({
      where: { treeId: member.treeId, role: 'owner' },
      select: { user: { select: { id: true, status: true } } },
    });
    const treeOwners = ownerRows
      .map((row) => row.user)
      .filter((user) => user.status === 'active')
      .map((user) => ({ id: user.id }));

    const drafts = projectErasureNotifications({
      memberId,
      action: erasureNotifyActionFromEvent(eventType),
      eventType,
      evidence,
      actorUserId,
      treeOwners,
    });
    if (drafts.length === 0) {
      return;
    }

    const pending: Array<{ userId: string; type: string; payloadJson: string }> = [];
    for (const draft of drafts) {
      const existing = await prisma.notification.findFirst({
        where: {
          userId: draft.userId,
          type: 'ERASURE_OWNER_NOTICE',
          payloadJson: { contains: evidence },
        },
      });
      if (existing === null || existing === undefined) {
        pending.push({ userId: draft.userId, type: draft.type, payloadJson: draft.payloadJson });
      }
    }
    if (pending.length === 0) {
      return;
    }

    await prisma.notification.createMany({ data: pending });
  } catch (err) {
    console.error('[erasure-notify-wiring] erasure notification emission failed (swallowed):', err);
  }
}

/**
 * Extract memberId from an erasure event row payloadJson. An erasure row holds
 * a payloadJson JSON body with "memberId":"..."; a JSON.parse failure or an
 * empty field falls back so emission stays safe to call from any wiring.
 */
export function erasureMemberIdFromPayload(payloadJson: string, fallback: string): string {
  try {
    const parsed = JSON.parse(payloadJson) as { memberId?: unknown };
    if (typeof parsed.memberId === 'string' && parsed.memberId.length > 0) {
      return parsed.memberId;
    }
  } catch {
    // payloadJson is not valid JSON: use the fallback, emission stays fire-and-log.
  }
  return fallback;
}
