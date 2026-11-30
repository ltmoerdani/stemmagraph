/**
 * Tests for the data recipient notification, phase II (STG v127-ii).
 * Cases covered: deceased exempt (Recital 27), effort threshold of 100
 * recipients (Art. 44.7.b), stale backup defer (backup-policy threshold),
 * standard notify (Art. 44.7.a), priority combination, reason populated,
 * and determinism with the same nowIso.
 */

import { describe, expect, it } from 'vitest';
import { BACKUP_STALENESS_THRESHOLD_DAYS } from './backup-policy';
import {
  evaluateRecipientNotification,
  type DataRecipientNotificationInput,
} from './data-recipient-notification';

const NOW = '2026-09-20T00:00:00.000Z';

function daysAgoIso(days: number): string {
  return new Date(Date.parse(NOW) - days * 86_400_000).toISOString();
}

function baseInput(overrides: Partial<DataRecipientNotificationInput>): DataRecipientNotificationInput {
  return {
    recipientCount: 3,
    lastBackupAt: daysAgoIso(1),
    deceasedFlag: false,
    nowIso: NOW,
    ...overrides,
  };
}

describe('evaluateRecipientNotification', () => {
  it('deceasedFlag true yields exempt per Recital 27', () => {
    const verdict = evaluateRecipientNotification(baseInput({ deceasedFlag: true }));
    expect(verdict.decision).toBe('exempt');
    expect(verdict.reason).toContain('Recital 27');
  });

  it('recipientCount of exactly 100 yields exempt via the effort threshold', () => {
    const verdict = evaluateRecipientNotification(baseInput({ recipientCount: 100 }));
    expect(verdict.decision).toBe('exempt');
    expect(verdict.reason).toContain('44.7.b');
  });

  it('recipientCount 99 still notifies', () => {
    const verdict = evaluateRecipientNotification(baseInput({ recipientCount: 99 }));
    expect(verdict.decision).toBe('notify');
  });

  it('recipientCount 100 without a backup still exempt via the effort threshold', () => {
    const verdict = evaluateRecipientNotification(baseInput({ recipientCount: 100, lastBackupAt: undefined }));
    expect(verdict.decision).toBe('exempt');
  });

  it('a backup older than the threshold yields a staleness defer', () => {
    const verdict = evaluateRecipientNotification(baseInput({ lastBackupAt: daysAgoIso(BACKUP_STALENESS_THRESHOLD_DAYS + 1) }));
    expect(verdict.decision).toBe('defer');
    expect(verdict.reason).toContain('stale');
  });

  it('a still-fresh backup yields notify', () => {
    const verdict = evaluateRecipientNotification(baseInput({ lastBackupAt: daysAgoIso(BACKUP_STALENESS_THRESHOLD_DAYS - 1) }));
    expect(verdict.decision).toBe('notify');
  });

  it('a backup age of exactly the threshold counts as stale and defers', () => {
    const verdict = evaluateRecipientNotification(baseInput({ lastBackupAt: daysAgoIso(BACKUP_STALENESS_THRESHOLD_DAYS) }));
    expect(verdict.decision).toBe('defer');
  });

  it('a backup age just below the threshold does not defer', () => {
    const verdict = evaluateRecipientNotification(baseInput({ lastBackupAt: daysAgoIso(BACKUP_STALENESS_THRESHOLD_DAYS - 1) }));
    expect(verdict.decision).not.toBe('defer');
  });

  it('a combination of deceased and a large count stays exempt because deceased comes first', () => {
    const verdict = evaluateRecipientNotification(baseInput({ deceasedFlag: true, recipientCount: 500 }));
    expect(verdict.decision).toBe('exempt');
    expect(verdict.reason).toContain('Recital 27');
  });

  it('absent lastBackupAt with a small count yields notify', () => {
    const verdict = evaluateRecipientNotification(baseInput({ lastBackupAt: undefined }));
    expect(verdict.decision).toBe('notify');
  });

  it('the notify reason carries the Art. 44.7.a notification content', () => {
    const verdict = evaluateRecipientNotification(baseInput({}));
    expect(verdict.reason).toContain('44.7.a');
  });

  it('every decision path yields a non-empty reason', () => {
    const inputs: DataRecipientNotificationInput[] = [
      baseInput({ deceasedFlag: true }),
      baseInput({ recipientCount: 150 }),
      baseInput({ lastBackupAt: daysAgoIso(60) }),
      baseInput({}),
    ];
    for (const input of inputs) {
      const verdict = evaluateRecipientNotification(input);
      expect(verdict.reason.length).toBeGreaterThan(0);
      expect(verdict.reason.trim()).toBe(verdict.reason);
    }
  });

  it('the function is deterministic: the same nowIso yields an identical verdict', () => {
    const input = baseInput({ recipientCount: 42, lastBackupAt: daysAgoIso(10) });
    const first = evaluateRecipientNotification(input);
    const second = evaluateRecipientNotification({ ...input });
    expect(second).toEqual(first);
  });

  it('a newer nowIso turns a fresh backup into a stale one', () => {
    const backupAt = daysAgoIso(29);
    const fresh = evaluateRecipientNotification(baseInput({ lastBackupAt: backupAt }));
    const later = evaluateRecipientNotification(baseInput({ lastBackupAt: backupAt, nowIso: '2026-10-21T00:00:00.000Z' }));
    expect(fresh.decision).toBe('notify');
    expect(later.decision).toBe('defer');
  });
});
