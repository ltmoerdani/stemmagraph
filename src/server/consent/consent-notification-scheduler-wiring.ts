/**
 * Data recipient notification scheduler wiring (STG v127-iii).
 * Connects the pure evaluateRecipientNotification module to the list of
 * active TreeShareLink rows through prisma, following the same pattern as
 * erasure-purge-scheduler-wiring: default 1 hour interval, a guard so
 * overlapping ticks are skipped, per-tick errors swallowed and logged,
 * plus stop and runOnce handles for testing.
 * This phase is evaluation and logging only: no email, no database writes,
 * no data change of any kind.
 * No em dashes, per the Anti-AI standard.
 */

import { evaluateRecipientNotification } from '../../lib/consent/data-recipient-notification';

/** One active link row: tree id and last-used time. */
export interface ActiveShareLinkRow {
  treeId: string;
  lastUsedAt: Date | null;
}

/** Active-link source, injectable for testing. */
export type FetchActiveLinks = () => Promise<ActiveShareLinkRow[]>;

/** Summary of one data recipient notification scan. */
export interface NotificationScanSummary {
  /** Number of links evaluated. */
  evaluated: number;
  /** Number of notify verdicts. */
  notify: number;
  /** Number of exempt verdicts. */
  exempt: number;
  /** Number of defer verdicts. */
  defer: number;
}

export interface ConsentNotificationSchedulerOptions {
  /** Real prisma instance, used only when fetchActiveLinks is not injected. */
  prisma: unknown;
  /** Spacing between ticks, default 3600000 ms (1 hour). */
  intervalMs?: number;
  /** Log sink, default console.log with a prefix. */
  log?: (msg: string, extra?: unknown) => void;
  /** Evaluation time source, injectable so it is deterministic. */
  nowIso?: () => string;
  /** Active-link source, injectable for testing. */
  fetchActiveLinks?: FetchActiveLinks;
}

export interface ConsentNotificationSchedulerHandle {
  stop(): void;
  runOnce(): Promise<NotificationScanSummary>;
}

const EMPTY_SUMMARY: NotificationScanSummary = {
  evaluated: 0,
  notify: 0,
  exempt: 0,
  defer: 0,
};

/**
 * Build the standard fetchActiveLinks from prisma: every TreeShareLink
 * that is not revoked, selected with only treeId and lastUsedAt.
 */
function buildDefaultFetchActiveLinks(prisma: unknown): FetchActiveLinks {
  return () => {
    const client = prisma as {
      treeShareLink?: {
        findMany(args: {
          where: { revokedAt: null };
          select: { treeId: boolean; lastUsedAt: boolean };
        }): Promise<ActiveShareLinkRow[]>;
      };
    };
    const delegate = client.treeShareLink;
    if (!delegate || typeof delegate.findMany !== 'function') {
      return Promise.reject(new Error('prisma.treeShareLink.findMany is not available'));
    }
    return delegate.findMany({
      where: { revokedAt: null },
      select: { treeId: true, lastUsedAt: true },
    });
  };
}

/**
 * Create and start the data recipient notification scheduler.
 * Schedules a periodic scan with a default interval of 1 hour (3600000 ms),
 * protects against overlapping execution (reentrant guard), swallows
 * per-tick errors, and returns a stop handle plus runOnce.
 * The scan only evaluates and logs a summary; there are no data side effects.
 */
export function createConsentNotificationScheduler(
  options: ConsentNotificationSchedulerOptions,
): ConsentNotificationSchedulerHandle {
  const intervalMs = options.intervalMs ?? 3600000;
  const fetchActiveLinks = options.fetchActiveLinks ?? buildDefaultFetchActiveLinks(options.prisma);
  const nowIso = options.nowIso ?? (() => new Date().toISOString());
  const log = options.log ?? ((msg: string, _extra?: unknown) => console.log(`[consent-notification-scheduler] ${msg}`));

  let running = false;
  let activeTick = false;
  let timer: NodeJS.Timeout | null = null;

  async function runOnce(): Promise<NotificationScanSummary> {
    if (activeTick) {
      log('scan skipped: previous tick is still running');
      return { ...EMPTY_SUMMARY };
    }
    activeTick = true;
    try {
      const links = await fetchActiveLinks();
      const summary: NotificationScanSummary = { ...EMPTY_SUMMARY };
      const now = nowIso();
      for (const link of links) {
        const verdict = evaluateRecipientNotification({
          recipientCount: 1,
          lastBackupAt: link.lastUsedAt ? link.lastUsedAt.toISOString() : undefined,
          deceasedFlag: false,
          nowIso: now,
        });
        summary.evaluated += 1;
        if (verdict.decision === 'notify') {
          summary.notify += 1;
        } else if (verdict.decision === 'exempt') {
          summary.exempt += 1;
        } else {
          summary.defer += 1;
        }
      }
      log(
        `scan complete: ${summary.evaluated} links evaluated, ${summary.notify} notify, ${summary.exempt} exempt, ${summary.defer} defer`,
      );
      return summary;
    } catch (err) {
      log('error on notification scan tick, swallowed:', (err as Error).message);
      return { ...EMPTY_SUMMARY };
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

  // Starts automatically when created, consistent with the erasure purge pattern
  start();

  return {
    stop,
    runOnce,
  };
}
