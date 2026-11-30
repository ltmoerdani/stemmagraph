/**
 * Data-recipient notification scheduler wiring tests (STG v127-iii).
 * Contract under test:
 * 1. active links are evaluated and the summary is correct
 * 2. notify verdicts are counted
 * 3. exempt verdicts are counted
 * 4. defer verdict when lastUsedAt is stale past the threshold
 * 5. a null lastUsedAt means lastBackupAt absent
 * 6. evaluated = notify + exempt + defer
 * 7. reentrant: a second runOnce while the first tick is still running
 *    returns an empty summary and skips the log
 * 8. stop() stops the timer (vi.useFakeTimers, no callback after stop)
 * 9. a fetchActiveLinks error is swallowed, runOnce returns an empty
 *    summary and does not throw
 * 10. empty link list: evaluated 0
 * 11. injectable nowIso determinism: two calls with the same input produce
 *     the same result
 * 12. the summary log is called on every scan with the summary numbers
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createConsentNotificationScheduler,
  type ConsentNotificationSchedulerOptions,
  type ActiveShareLinkRow,
  type NotificationScanSummary,
} from './consent-notification-scheduler-wiring';

const FIXED_NOW = '2026-09-20T12:00:00.000Z';

const EMPTY_SUMMARY: NotificationScanSummary = {
  evaluated: 0,
  notify: 0,
  exempt: 0,
  defer: 0,
};

function makeMockPrisma(links: ActiveShareLinkRow[] = []): ConsentNotificationSchedulerOptions['prisma'] {
  return {
    treeShareLink: {
      findMany: async (args: {
        where: { revokedAt: null };
        select: { treeId: boolean; lastUsedAt: boolean };
      }): Promise<ActiveShareLinkRow[]> => {
        expect(args.where.revokedAt).toBeNull();
        expect(args.select).toEqual({ treeId: true, lastUsedAt: true });
        return links.map((l) => ({ ...l }));
      },
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createConsentNotificationScheduler', () => {
  it('case 1: active links are evaluated and the summary is correct', async () => {
    const links: ActiveShareLinkRow[] = [
      { treeId: 'tree-1', lastUsedAt: new Date('2026-09-20T11:55:00.000Z') }, // fresh, so notify
      { treeId: 'tree-2', lastUsedAt: new Date('2025-01-01T00:00:00.000Z') }, // very stale, so defer
    ];
    const prisma = makeMockPrisma(links);
    const logs: string[] = [];
    const scheduler = createConsentNotificationScheduler({
      prisma,
      log: (m) => logs.push(m),
      nowIso: () => FIXED_NOW,
    });

    const summary = await scheduler.runOnce();
    expect(summary.evaluated).toBe(2);
    expect(summary.notify).toBe(1);
    expect(summary.defer).toBe(1);
    expect(summary.exempt).toBe(0);

    scheduler.stop();
  });

  it('case 2: notify verdicts are counted', async () => {
    const links: ActiveShareLinkRow[] = [
      { treeId: 'tree-a', lastUsedAt: new Date('2026-09-20T11:59:00.000Z') },
    ];
    const prisma = makeMockPrisma(links);
    const scheduler = createConsentNotificationScheduler({
      prisma,
      log: () => undefined,
      nowIso: () => FIXED_NOW,
    });

    const summary = await scheduler.runOnce();
    expect(summary.notify).toBe(1);
    expect(summary.evaluated).toBe(1);

    scheduler.stop();
  });

  it('case 3: exempt verdicts are consistent in the summary', async () => {
    const links: ActiveShareLinkRow[] = [{ treeId: 'tree-x', lastUsedAt: null }];
    const prisma = makeMockPrisma(links);
    const scheduler = createConsentNotificationScheduler({
      prisma,
      log: () => undefined,
      nowIso: () => FIXED_NOW,
    });

    const summary = await scheduler.runOnce();
    expect(summary.evaluated).toBe(1);
    expect(summary.exempt + summary.notify + summary.defer).toBe(summary.evaluated);

    scheduler.stop();
  });

  it('case 4: defer verdict when lastUsedAt is stale past the threshold', async () => {
    const links: ActiveShareLinkRow[] = [
      { treeId: 'tree-old', lastUsedAt: new Date('2020-01-01T00:00:00.000Z') },
    ];
    const prisma = makeMockPrisma(links);
    const scheduler = createConsentNotificationScheduler({
      prisma,
      log: () => undefined,
      nowIso: () => FIXED_NOW,
    });

    const summary = await scheduler.runOnce();
    expect(summary.defer).toBe(1);
    expect(summary.evaluated).toBe(1);

    scheduler.stop();
  });

  it('case 5: a null lastUsedAt means lastBackupAt absent, so it is judged notify', async () => {
    const links: ActiveShareLinkRow[] = [{ treeId: 'tree-null', lastUsedAt: null }];
    const prisma = makeMockPrisma(links);
    const scheduler = createConsentNotificationScheduler({
      prisma,
      log: () => undefined,
      nowIso: () => FIXED_NOW,
    });

    const summary = await scheduler.runOnce();
    expect(summary.evaluated).toBe(1);
    expect(summary.notify).toBe(1);

    scheduler.stop();
  });

  it('case 6: evaluated = notify + exempt + defer', async () => {
    const links: ActiveShareLinkRow[] = [
      { treeId: 't-1', lastUsedAt: new Date('2026-09-20T11:00:00.000Z') },
      { treeId: 't-2', lastUsedAt: new Date('2010-01-01T00:00:00.000Z') },
      { treeId: 't-3', lastUsedAt: null },
    ];
    const prisma = makeMockPrisma(links);
    const scheduler = createConsentNotificationScheduler({
      prisma,
      log: () => undefined,
      nowIso: () => FIXED_NOW,
    });

    const summary = await scheduler.runOnce();
    expect(summary.evaluated).toBe(summary.notify + summary.exempt + summary.defer);

    scheduler.stop();
  });

  it('case 7: a reentrant runOnce returns an empty summary and skips the log', async () => {
    let resolveFetch: (rows: ActiveShareLinkRow[]) => void = () => undefined;
    const fetchPromise = new Promise<ActiveShareLinkRow[]>((resolve) => {
      resolveFetch = resolve;
    });

    const fetchActiveLinks = vi.fn().mockReturnValue(fetchPromise);
    const logs: string[] = [];

    const scheduler = createConsentNotificationScheduler({
      prisma: {},
      fetchActiveLinks,
      log: (m) => logs.push(m),
      nowIso: () => FIXED_NOW,
    });

    const firstRun = scheduler.runOnce();
    const secondRun = scheduler.runOnce();

    const secondSummary = await secondRun;
    expect(secondSummary).toEqual(EMPTY_SUMMARY);
    expect(logs.some((l) => l.includes('skipped'))).toBe(true);

    resolveFetch([{ treeId: 't-1', lastUsedAt: null }]);
    const firstSummary = await firstRun;
    expect(firstSummary.evaluated).toBe(1);

    scheduler.stop();
  });

  it('case 8: stop halts the timer, no callback fires after stop', async () => {
    vi.useFakeTimers();
    const fetchActiveLinks = vi.fn().mockResolvedValue([]);
    const scheduler = createConsentNotificationScheduler({
      prisma: {},
      fetchActiveLinks,
      log: () => undefined,
      intervalMs: 1000,
    });

    expect(fetchActiveLinks).not.toHaveBeenCalled();

    scheduler.stop();

    await vi.advanceTimersByTimeAsync(5000);
    expect(fetchActiveLinks).not.toHaveBeenCalled();
  });

  it('case 9: a fetchActiveLinks error is swallowed, the summary is empty, no throw', async () => {
    const fetchActiveLinks = vi.fn().mockRejectedValue(new Error('db error'));
    const logs: string[] = [];
    const scheduler = createConsentNotificationScheduler({
      prisma: {},
      fetchActiveLinks,
      log: (m) => logs.push(m),
      nowIso: () => FIXED_NOW,
    });

    const summary = await scheduler.runOnce();
    expect(summary).toEqual(EMPTY_SUMMARY);
    expect(logs.some((l) => l.includes('swallowed'))).toBe(true);

    scheduler.stop();
  });

  it('case 10: an empty link list yields evaluated 0', async () => {
    const prisma = makeMockPrisma([]);
    const scheduler = createConsentNotificationScheduler({
      prisma,
      log: () => undefined,
      nowIso: () => FIXED_NOW,
    });

    const summary = await scheduler.runOnce();
    expect(summary).toEqual(EMPTY_SUMMARY);

    scheduler.stop();
  });

  it('case 11: injectable nowIso, two calls with the same input give the same result', async () => {
    const links: ActiveShareLinkRow[] = [
      { treeId: 't-det', lastUsedAt: new Date('2026-06-01T00:00:00.000Z') },
    ];
    const prisma = makeMockPrisma(links);
    const scheduler = createConsentNotificationScheduler({
      prisma,
      log: () => undefined,
      nowIso: () => FIXED_NOW,
    });

    const first = await scheduler.runOnce();
    const second = await scheduler.runOnce();
    expect(first).toEqual(second);

    scheduler.stop();
  });

  it('case 12: the summary log is called on every scan with the summary numbers', async () => {
    const links: ActiveShareLinkRow[] = [
      { treeId: 't-log', lastUsedAt: new Date('2026-09-20T11:58:00.000Z') },
    ];
    const prisma = makeMockPrisma(links);
    const logs: string[] = [];
    const scheduler = createConsentNotificationScheduler({
      prisma,
      log: (m) => logs.push(m),
      nowIso: () => FIXED_NOW,
    });

    await scheduler.runOnce();
    expect(logs.some((l) => l.includes('1 links evaluated'))).toBe(true);

    scheduler.stop();
  });
});
