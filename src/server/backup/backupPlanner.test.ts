/**
 * v406 tests for the pure backup planner: deterministic file names from a
 * fixed UTC Date, and keep-newest retention planning that deletes oldest
 * first.
 */
import { describe, expect, it } from 'vitest';
import { backupFileNameFor, planRetention } from './backupPlanner';

describe('backupFileNameFor', () => {
  it('produces a deterministic name from a fixed UTC Date', () => {
    const d = new Date('2026-05-04T07:08:09Z');
    expect(backupFileNameFor(d)).toBe('stemmagraph-backup-20260504T070809Z.db');
  });

  it('pads single-digit components to two digits', () => {
    const d = new Date('2026-01-02T03:04:05Z');
    expect(backupFileNameFor(d)).toBe('stemmagraph-backup-20260102T030405Z.db');
  });

  it('consistent for the same input', () => {
    const d = new Date('2025-12-31T23:59:59Z');
    expect(backupFileNameFor(d)).toBe(backupFileNameFor(new Date(d.getTime())));
  });
});

describe('planRetention', () => {
  it('keep 14 of 20 files: delete the 6 oldest, ordered by ascending name', () => {
    const files = Array.from({ length: 20 }, (_, i) => {
      const n = String(i + 1).padStart(2, '0');
      return `stemmagraph-backup-20260101T0000${n}Z.db`;
    });
    const toDelete = planRetention(files, 14);
    expect(toDelete).toHaveLength(6);
    expect(toDelete).toEqual(files.slice(0, 6));
    const sisa = files.filter((f) => !toDelete.includes(f));
    expect(sisa).toEqual(files.slice(6));
  });

  it('fewer files than keep: nothing is deleted', () => {
    const files = ['b-3.db', 'a-1.db', 'c-2.db'];
    expect(planRetention(files, 14)).toEqual([]);
  });

  it('empty array: empty result', () => {
    expect(planRetention([], 14)).toEqual([]);
  });

  it('file count exactly equal to keep: nothing is deleted', () => {
    const files = ['a.db', 'b.db', 'c.db', 'd.db'];
    expect(planRetention(files, 4)).toEqual([]);
  });

  it('random input order is still sorted: oldest first', () => {
    const files = ['c.db', 'a.db', 'd.db', 'b.db'];
    expect(planRetention(files, 2)).toEqual(['a.db', 'b.db']);
  });
});
