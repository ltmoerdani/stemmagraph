/**
 * Server-side erasure purge scheduler wiring (STG v123-ii).
 * Connects the ErasurePurgeScheduler core to a real prisma instance,
 * provides a scheduled unref'd setInterval, per-tick error swallowing,
 * reentrancy protection, and a stop handle for testing.
 * No em dashes, per the Anti-AI standard.
 */

import {
  scanErasurePurges,
  type ErasurePurgeSchedulerDeps,
  type ErasurePurgeSchedulerSummary,
} from './erasure-purge-scheduler';
import { executeErasurePurge, type ErasurePurgeAuditRow, type MemberPurgeableData } from '../../lib/consent/erasure-purge-execute';
import type { ErasureEventType } from '../../lib/consent/erasure-wiring';
import {
  resolveDekForKeyId,
  resolveDekOrNull,
  resolveTreeIdForMember,
  listMemberEventRows,
  encryptEventForWrite,
  type ErasureCryptoPrismaClient,
} from './erasure-crypto-wiring';
import {
  emitErasureOwnerNotifications,
  erasureMemberIdFromPayload,
  type ErasureNotificationPrismaClient,
} from './erasure-notify-wiring';

/**
 * Minimal prisma shape for the purge scheduler: familyMember (id list +
 * findUnique to resolve treeId), the event ledger, plus treeMember and
 * notification needed by owner notification emission.
 *
 * Two slices from other consent helpers are used as is so this structural
 * type does not drift from what is actually called:
 * resolveTreeIdForMember calls familyMember.findUnique, and
 * emitErasureOwnerNotifications calls treeMember + notification.
 */
export interface ErasurePurgeSchedulerPrismaClient
  extends ErasureCryptoPrismaClient,
    ErasureNotificationPrismaClient {
  familyMember: ErasureCryptoPrismaClient['familyMember'] & {
    findMany(args?: {
      select?: { id?: boolean };
      where?: { id: string };
    }): Promise<Array<{ id: string } & Record<string, unknown>>>;
  };
  event: {
    findMany(args: {
      where: {
        type: { in: string[] };
      };
      orderBy: { createdAt: 'asc' };
    }): Promise<Array<{ type: string; payloadJson: string }>>;
    create(args: {
      data: { type: string; payloadJson: string };
    }): Promise<unknown>;
  };
  familyMemberData?: {
    findUnique(args: { where: { id: string } }): Promise<Record<string, unknown> | null>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<unknown>;
  };
}

export interface ErasurePurgeSchedulerOptions {
  prisma: ErasurePurgeSchedulerPrismaClient;
  intervalMs?: number;
  deps?: ErasurePurgeSchedulerDeps;
  log?: (message: string, ...args: unknown[]) => void;
}

export interface ErasurePurgeSchedulerHandle {
  stop(): void;
  runOnce(): Promise<ErasurePurgeSchedulerSummary>;
  isRunning(): boolean;
}

/**
 * Build the standard ErasurePurgeSchedulerDeps from a real prisma.
 * Takes the member id list from familyMember, the event ledger from the Event model,
 * and runs the purge via executeErasurePurge with getMember/updateMember callbacks
 * from familyMember.
 */
export function buildDefaultErasurePurgeSchedulerDeps(
  prisma: ErasurePurgeSchedulerPrismaClient,
): ErasurePurgeSchedulerDeps {
  return {
    listMemberIds: async () => {
      const members = await prisma.familyMember.findMany({ select: { id: true } });
      return members.map((m) => m.id);
    },
    listEvents: async (memberId: string) => {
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
    executePurge: async (memberId: string) => {
      const executeDeps = {
        listEvents: async (id: string) => {
          const rawRows = await prisma.event.findMany({
            where: {
              type: {
                in: ['erasure.requested', 'erasure.completed', 'erasure.cancelled'],
              },
            },
            orderBy: { createdAt: 'asc' },
          });
          const treeId = await resolveTreeIdForMember(prisma, id);
          const key = treeId ? resolveDekOrNull(treeId) : null;
          // Since v423 slice 3b2: the per-keyId DEK resolver is passed when
          // treeId is available so rows with an older-generation keyId remain
          // readable after key rotation; when treeId is null, the old path is preserved.
          return listMemberEventRows(
            rawRows,
            key?.dek ?? null,
            key?.keyId ?? 'legacy',
            id,
            treeId ? resolveDekForKeyId(treeId) : undefined,
          ).map((row) => ({
            type: row.type as ErasureEventType,
            payloadJson: row.payloadJson,
          }));
        },
        getMember: async (id: string): Promise<MemberPurgeableData | null> => {
          const member = await prisma.familyMember.findMany({
            where: { id },
          });
          return (member[0] as unknown as MemberPurgeableData) ?? null;
        },
        updateMember: async (id: string, updated: MemberPurgeableData) => {
          // Use a prisma raw update or the member data approval approach.
          // Take the relevant PII fields and update familyMember.
          const safeData: Record<string, unknown> = {};
          const fields = ['email', 'phone', 'photoUrl', 'currentLocation', 'notes'];
          for (const f of fields) {
            if (Object.prototype.hasOwnProperty.call(updated, f)) {
              safeData[f] = updated[f];
            }
          }
          // If prisma has a familyMember update
          const clientWithUpdate = prisma as unknown as {
            familyMember: {
              update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<unknown>;
            };
          };
          if (clientWithUpdate.familyMember && typeof clientWithUpdate.familyMember.update === 'function') {
            await clientWithUpdate.familyMember.update({
              where: { id },
              data: safeData,
            });
          }
        },
        appendEvent: async (row: ErasurePurgeAuditRow) => {
          // Controlled fail-open encryption: when the member's treeId does not
          // exist or resolving the DEK fails, the payload is passed through as
          // plaintext; when treeId is available, payloadJson is stored as an
          // encrypted envelope. memberId is in the executePurge closure scope.
          let payloadJson = row.payloadJson;
          try {
            const parsedPayload: unknown = JSON.parse(row.payloadJson);
            const treeId = await resolveTreeIdForMember(prisma, memberId);
            if (treeId !== null) {
              payloadJson = encryptEventForWrite(treeId, parsedPayload).stored;
            }
          } catch {
            payloadJson = row.payloadJson;
          }
          await prisma.event.create({
            data: {
              type: row.type,
              payloadJson,
            },
          });

          // GOAL v421 SLICE 2: after the erasure.purged audit is appended,
          // owner notification emission is fire-and-log. An empty actor means
          // the trigger is the system scheduler, so every active owner gets the notice.
          await emitErasureOwnerNotifications({
            prisma,
            memberId: erasureMemberIdFromPayload(row.payloadJson, memberId),
            eventType: row.type,
            actorUserId: '',
            evidence: new Date().toISOString(),
          });
        },
        nowIso: () => new Date().toISOString(),
      };
      return executeErasurePurge(memberId, executeDeps);
    },
    nowIso: () => new Date().toISOString(),
  };
}

/**
 * Create and start the managed erasure purge scheduler.
 * Schedules a periodic scan with a default interval of 1 hour (3600000 ms),
 * protects against overlapping execution (reentrant guard), swallows per-tick errors,
 * and returns a stop handle plus runOnce.
 */
export function createErasurePurgeScheduler(
  options: ErasurePurgeSchedulerOptions,
): ErasurePurgeSchedulerHandle {
  const intervalMs = options.intervalMs ?? 3600000;
  const deps = options.deps ?? buildDefaultErasurePurgeSchedulerDeps(options.prisma);
  const log = options.log ?? ((msg: string) => console.log(`[erasure-purge-scheduler] ${msg}`));

  let running = false;
  let activeTick = false;
  let timer: NodeJS.Timeout | null = null;

  async function runOnce(): Promise<ErasurePurgeSchedulerSummary> {
    if (activeTick) {
      log('scan skipped: previous tick is still running');
      return { candidates: [], purged: [], skipped: [] };
    }
    activeTick = true;
    try {
      const summary = await scanErasurePurges(deps);
      if (summary.candidates.length > 0) {
        log(`scan complete: ${summary.candidates.length} candidates, ${summary.purged.length} purged`);
      }
      return summary;
    } catch (err) {
      log('uncaught error on purge scan tick:', (err as Error).message);
      return { candidates: [], purged: [], skipped: [] };
    } finally {
      activeTick = false;
    }
  }

  function start(): void {
    if (running) return;
    running = true;
    timer = setInterval(() => {
      runOnce().catch((err) => {
        log('setInterval tick error swallowed:', (err as Error).message);
      });
    }, intervalMs);

    if (timer && typeof timer.unref === 'function') {
      timer.unref();
    }
  }

  function stop(): void {
    if (!running) return;
    running = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  // Starts automatically when created
  start();

  return {
    stop,
    runOnce,
    isRunning: () => running,
  };
}
