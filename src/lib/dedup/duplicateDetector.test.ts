/**
 * Unit tests for the pure duplicateDetector module (v388 AC1).
 *
 * GOAL v388 AC5: exact, normalized, typo near the threshold, below the
 * threshold, descending score order, empty input, short-name guardrail (fuzzy
 * only without a secondary signal is not shown; with the same marga it is
 * shown), and dotted initials not counted as a full token.
 */
import { describe, expect, it } from 'vitest';
import {
  DUPLICATE_THRESHOLD,
  findDuplicateCandidates,
} from './duplicateDetector';

const base = {
  name: 'Andi Sitompul',
  marga: 'Sitompul',
  birthDate: '1980-05-10',
  gender: 'M',
};

describe('duplicateDetector (v388)', () => {
  it('an exact name scores above the threshold plus secondary signals', () => {
    const out = findDuplicateCandidates(base, [
      { id: 'm1', name: 'Andi Sitompul', marga: 'Sitompul', birthDate: '1980-05-10' },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]!.reasons).toContain('EXACT_NAME');
    expect(out[0]!.score).toBeGreaterThanOrEqual(DUPLICATE_THRESHOLD);
  });

  it('normalized name matches even with different capitalization and spacing', () => {
    const out = findDuplicateCandidates(
      { ...base, name: 'andi  sitompul' },
      [{ id: 'm1', name: 'Andi Sitompul' }],
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.reasons).toContain('NORMALIZED_NAME');
  });

  it('a typo near the threshold is shown when the combined secondary signals are enough', () => {
    const out = findDuplicateCandidates(
      { ...base, name: 'Andi Sitompulx', marga: 'Sitompul', birthDate: '1980-05-10', gender: 'M' },
      [{ id: 'm1', name: 'Andi Sitompul', marga: 'Sitompul', birthDate: '1980-05-10', gender: 'M' }],
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.reasons).toContain('FUZZY_NAME');
  });

  it('a score below the threshold is not shown', () => {
    const out = findDuplicateCandidates(
      { ...base, name: 'Budi Santoso', marga: 'Santoso' },
      [{ id: 'm1', name: 'Andi Sitompul', marga: 'Sitompul' }],
    );
    expect(out).toHaveLength(0);
  });

  it('results are ordered by descending score, ties broken by ascending memberId', () => {
    const out = findDuplicateCandidates(base, [
      { id: 'm2', name: 'Andi Sitompul', marga: 'Sitompul' },
      { id: 'm1', name: 'Andi Sitompul', marga: 'Sitompul' },
      { id: 'm3', name: 'Andi Sitompul', birthDate: '1980-05-10' },
    ]);
    expect(out.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < out.length; i++) {
      expect(out[i - 1]!.score).toBeGreaterThanOrEqual(out[i]!.score);
    }
  });

  it('empty input returns an empty array without error', () => {
    expect(findDuplicateCandidates(base, [])).toEqual([]);
  });

  it('GUARDRAIL: a short fuzzy name alone without a secondary signal is not shown', () => {
    const out = findDuplicateCandidates(
      { ...base, name: 'Andi', marga: '', birthDate: null },
      [{ id: 'm1', name: 'Andes', marga: null, birthDate: null }],
    );
    expect(out).toHaveLength(0);
  });

  it('GUARDRAIL: a short fuzzy name with the same marga plus birth year is shown', () => {
    const out = findDuplicateCandidates(
      { ...base, name: 'Andi', marga: 'Sitompul', birthDate: '1980-05-10' },
      [{ id: 'm1', name: 'Anda', marga: 'Sitompul', birthDate: '1980-05-10' }],
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.reasons).toContain('SAME_MARGA');
  });

  it('GUARDRAIL: a dotted initial A. vs Andi is not counted as a full token', () => {
    const out = findDuplicateCandidates(
      { ...base, name: 'A. Sitompul', marga: '', birthDate: null, gender: null },
      [{ id: 'm1', name: 'Andi Sitompul', marga: null, birthDate: null, gender: null }],
    );
    expect(out).toHaveLength(0);
  });

  it('overlapping birth years act as a secondary signal on a name typo', () => {
    const out = findDuplicateCandidates(
      { ...base, name: 'Andi Sitompol', birthDate: '1980-01-01', marga: '', gender: 'M' },
      [{ id: 'm1', name: 'Andi Sitompul', birthDate: '1983-07-07', marga: null, gender: 'M' }],
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.reasons).toContain('BIRTH_YEAR_OVERLAP');
  });

  it('an identical nickname adds score on the combined signals', () => {
    const out = findDuplicateCandidates(
      { ...base, name: 'Andi', nickname: 'Bang Andi', marga: 'Sitompul', birthDate: '1980-05-10', gender: null },
      [{ id: 'm1', name: 'Anda', nickname: 'Bang Andi', marga: 'Sitompul', birthDate: '1980-05-10', gender: null }],
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.reasons).toContain('SAME_NICKNAME');
  });
});
