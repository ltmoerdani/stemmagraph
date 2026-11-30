/**
 * Tests for the backup staleness policy, phase I (STG v127-i).
 * Cases covered: the exact 30-day boundary, above and below it, an age
 * of zero, merge point present and empty, retention cap inside and outside,
 * ISO parse determinism, and safe fallbacks for broken input.
 */

import { describe, expect, it } from 'vitest';
import {
  BACKUP_RETENTION_CAP_DAYS,
  BACKUP_STALENESS_THRESHOLD_DAYS,
  backupStalenessDays,
  evaluateBackupPolicy,
  isBackupStale,
} from './backup-policy';

const NOW = '2026-09-20T00:00:00.000Z';

function daysAgoIso(days: number, offsetMs = 0): string {
  return new Date(Date.parse(NOW) - days * 86_400_000 + offsetMs).toISOString();
}

describe('backupStalenessDays', () => {
  it('an age of exactly 30 days yields 30', () => {
    expect(backupStalenessDays(daysAgoIso(30), NOW)).toBe(30);
  });

  it('an age above 30 days yields 31', () => {
    expect(backupStalenessDays(daysAgoIso(31), NOW)).toBe(31);
  });

  it('an age below 30 days yields 29', () => {
    expect(backupStalenessDays(daysAgoIso(29), NOW)).toBe(29);
  });

  it('an age of 0 days yields 0', () => {
    expect(backupStalenessDays(NOW, NOW)).toBe(0);
  });
});

describe('isBackupStale', () => {
  it('exactly 30 days counts as stale (threshold inclusive)', () => {
    expect(isBackupStale(daysAgoIso(30), NOW)).toBe(true);
  });

  it('30 days minus 1 millisecond is not stale yet', () => {
    expect(isBackupStale(daysAgoIso(30, 1), NOW)).toBe(false);
  });

  it('a broken timestamp counts as stale without throwing an error', () => {
    expect(isBackupStale('bukan-iso', NOW)).toBe(true);
  });
});

describe('evaluateBackupPolicy', () => {
  it('merge point present: the delta since the merge point is computed', () => {
    const verdict = evaluateBackupPolicy(
      { lastBackupAt: daysAgoIso(10), mergePointAt: daysAgoIso(7) },
      NOW,
    );
    expect(verdict.deltaSinceMergePointDays).toBe(7);
    expect(verdict.isStale).toBe(false);
  });

  it('merge point empty (field absent): delta is null', () => {
    const verdict = evaluateBackupPolicy({ lastBackupAt: daysAgoIso(5) }, NOW);
    expect(verdict.deltaSinceMergePointDays).toBeNull();
  });

  it('an empty-string merge point is treated as empty: delta is null', () => {
    const verdict = evaluateBackupPolicy(
      { lastBackupAt: daysAgoIso(5), mergePointAt: '' },
      NOW,
    );
    expect(verdict.deltaSinceMergePointDays).toBeNull();
  });

  it('an age of 45 days is still within the retention cap but already stale', () => {
    const verdict = evaluateBackupPolicy({ lastBackupAt: daysAgoIso(45) }, NOW);
    expect(verdict.isStale).toBe(true);
    expect(verdict.withinRetention).toBe(true);
  });

  it('an age of 91 days exceeds the retention cap', () => {
    const verdict = evaluateBackupPolicy({ lastBackupAt: daysAgoIso(91) }, NOW);
    expect(verdict.withinRetention).toBe(false);
  });

  it('broken lastBackupAt: safe fallback, no throw, stale and outside retention', () => {
    const verdict = evaluateBackupPolicy({ lastBackupAt: 'not-a-date' }, NOW);
    expect(verdict.isStale).toBe(true);
    expect(verdict.withinRetention).toBe(false);
    expect(verdict.ageDays).toBe(Number.POSITIVE_INFINITY);
  });

  it('determinism: identical results for equivalent inputs and offset formats', () => {
    const a = evaluateBackupPolicy(
      { lastBackupAt: '2026-09-13T00:00:00.000Z', mergePointAt: '2026-09-10T00:00:00.000Z' },
      NOW,
    );
    const b = evaluateBackupPolicy(
      { lastBackupAt: '2026-09-13T07:00:00+07:00', mergePointAt: '2026-09-10T02:00:00+02:00' },
      NOW,
    );
    expect(b).toEqual(a);
    expect(a.deltaSinceMergePointDays).toBe(10);
  });
});

describe('policy constants', () => {
  it('threshold 30 and retention cap 90, with the cap at 3x the threshold', () => {
    expect(BACKUP_STALENESS_THRESHOLD_DAYS).toBe(30);
    expect(BACKUP_RETENTION_CAP_DAYS).toBe(90);
    expect(BACKUP_RETENTION_CAP_DAYS).toBe(BACKUP_STALENESS_THRESHOLD_DAYS * 3);
  });
});
