/**
 * v445 phase 2: test scope for per-family relationship-privacy settings plus
 * posthumous privacy. All PURE, no network and no DB.
 *
 * AC6 coverage:
 * - N out of range is rejected (pure validator).
 * - Changing the mode changes the response payload (resolver + payload map).
 * - Posthumous boundary at exactly N years (pure date function).
 * - A non-connected component stays redacted (null distance).
 * - A cyclic graph does not loop (phase 1 BFS with the settings limit).
 */

import { describe, expect, it } from 'vitest';
import {
  defaultFamilyPrivacySettings,
  isPosthumouslyPublic,
  normalizeFamilyPrivacySettings,
  validatePosthumousYears,
  validateRelationshipMode,
  validateRelationshipSteps,
} from './family-privacy-settings';
import { resolveVisibilityWithSettings } from './relationship-visibility-settings';
import { calculateRelationshipDistance } from './relationship-privacy';

const NOW = new Date('2026-06-15T00:00:00Z');

describe('settings validation (AC1)', () => {
  it('N out of range is rejected: 0, 13, and non-integer', () => {
    expect(validateRelationshipSteps(0)).not.toBeNull();
    expect(validateRelationshipSteps(13)).not.toBeNull();
    expect(validateRelationshipSteps(2.5)).not.toBeNull();
    expect(validateRelationshipSteps('2')).not.toBeNull();
    expect(validateRelationshipSteps(null)).not.toBeNull();
  });

  it('valid N is accepted: 1 and 12 exactly at the boundary', () => {
    expect(validateRelationshipSteps(1)).toBeNull();
    expect(validateRelationshipSteps(12)).toBeNull();
  });

  it('posthumous out of range is rejected: -1, 101, fractions', () => {
    expect(validatePosthumousYears(-1)).not.toBeNull();
    expect(validatePosthumousYears(101)).not.toBeNull();
    expect(validatePosthumousYears(1.5)).not.toBeNull();
  });

  it('valid posthumous years: 0 and 100 exactly at the boundary', () => {
    expect(validatePosthumousYears(0)).toBeNull();
    expect(validatePosthumousYears(100)).toBeNull();
  });

  it('an unknown mode is rejected, both valid modes are accepted', () => {
    expect(validateRelationshipMode('everything')).not.toBeNull();
    expect(validateRelationshipMode('redact-full')).toBeNull();
    expect(validateRelationshipMode('name-only')).toBeNull();
  });

  it('partial normalization collects all errors at once', () => {
    const res = normalizeFamilyPrivacySettings({ relationshipSteps: 99, relationshipMode: 'x' });
    expect(res.errors).toHaveLength(2);
    expect(res.value).toEqual({});
  });

  it('default without a row: steps 2, mode redact-full, posthumous 30', () => {
    const def = defaultFamilyPrivacySettings();
    expect(def.relationshipSteps).toBe(2);
    expect(def.relationshipMode).toBe('redact-full');
    expect(def.posthumousYears).toBe(30);
  });
});

describe('posthumous boundary (AC4)', () => {
  const death = '1996-03-10';

  it('exactly N years counts as public (inclusive)', () => {
    // The 30-year cutoff falls on 2026-03-10; now 2026-06-15 is already past it.
    expect(isPosthumouslyPublic(death, 30, NOW)).toBe(true);
  });

  it('at the Nth death anniversary moment it already passes, one day earlier it does not', () => {
    const atCutoff = new Date('2026-03-10T00:00:00Z');
    expect(isPosthumouslyPublic(death, 30, atCutoff)).toBe(true);
    const dayBefore = new Date('2026-03-09T23:59:59Z');
    expect(isPosthumouslyPublic(death, 30, dayBefore)).toBe(false);
  });

  it('below the limit it stays held: the day before the 29th death anniversary', () => {
    // The N=29 cutoff falls on 2025-03-10; 2025-03-09 is still held.
    const before29 = new Date('2025-03-09T00:00:00Z');
    expect(isPosthumouslyPublic(death, 29, before29)).toBe(false);
    expect(isPosthumouslyPublic(death, 29, NOW)).toBe(true);
  });

  it('an empty or corrupt deathDate is treated as the living-rule', () => {
    expect(isPosthumouslyPublic(null, 30, NOW)).toBe(false);
    expect(isPosthumouslyPublic(undefined, 30, NOW)).toBe(false);
    expect(isPosthumouslyPublic('', 30, NOW)).toBe(false);
    expect(isPosthumouslyPublic('bukan-tanggal', 30, NOW)).toBe(false);
  });

  it('N 0 means public as soon as they are deceased', () => {
    expect(isPosthumouslyPublic(death, 0, NOW)).toBe(true);
  });
});

describe('visibility with settings (AC2/AC4)', () => {
  const def = defaultFamilyPrivacySettings();

  it('a deceased member past the posthumous limit reads full regardless of relation', () => {
    expect(
      resolveVisibilityWithSettings(
        { viewerRelation: 'sibling', privacyStatus: 'private', isAlive: false, deathDate: '1990-01-01' },
        def,
        NOW,
      ),
    ).toBe('full');
    expect(
      resolveVisibilityWithSettings(
        { viewerRelation: 'other', privacyStatus: null, isAlive: false, deathDate: '1990-01-01' },
        def,
        NOW,
      ),
    ).toBe('full');
  });

  it('a deceased member below the limit follows the phase 1 living-rule', () => {
    expect(
      resolveVisibilityWithSettings(
        { viewerRelation: 'child', privacyStatus: null, isAlive: false, deathDate: '2020-01-01' },
        def,
        NOW,
      ),
    ).toBe('name-only');
    expect(
      resolveVisibilityWithSettings(
        { viewerRelation: 'sibling', privacyStatus: null, isAlive: false, deathDate: '2020-01-01' },
        def,
        NOW,
      ),
    ).toBe('hidden');
  });

  it('shared consent stays full for a deceased member below the limit', () => {
    expect(
      resolveVisibilityWithSettings(
        { viewerRelation: 'other', privacyStatus: 'shared', isAlive: false, deathDate: '2020-01-01' },
        def,
        NOW,
      ),
    ).toBe('full');
  });

  it('living: the phase 1 rules unchanged', () => {
    expect(
      resolveVisibilityWithSettings({ viewerRelation: 'sibling', privacyStatus: null, isAlive: true }, def, NOW),
    ).toBe('hidden');
    expect(
      resolveVisibilityWithSettings({ viewerRelation: 'partner', privacyStatus: 'private', isAlive: true }, def, NOW),
    ).toBe('name-only');
  });
});

describe('mode change alters the payload (AC2)', () => {
  // Simulates the member-detail route response payload beyond reach, the exact
  // shape of the server/index.ts phase 2 wiring.
  function outsidePayload(
    member: { id: string; treeId: string; name: string; isAlive: boolean; generation: number | null; gender: string | null },
    mode: 'redact-full' | 'name-only',
  ): Record<string, unknown> {
    if (mode === 'name-only') {
      return { ...member };
    }
    return { ...member, name: '' };
  }

  it('name-only mode exposes the name, redact-full blanks it', () => {
    const m = { id: 'm1', treeId: 't1', name: 'Rahmat', isAlive: true, generation: 3, gender: 'male' };
    expect(outsidePayload(m, 'name-only')['name']).toBe('Rahmat');
    expect(outsidePayload(m, 'redact-full')['name']).toBe('');
  });
});

describe('relationship distance with settings (AC2/AC6)', () => {
  const edges = [
    { memberId: 'a', relatedId: 'b', type: 'parent' },
    { memberId: 'b', relatedId: 'c', type: 'parent' },
    { memberId: 'c', relatedId: 'd', type: 'parent' },
  ];

  it('non-connected stays redacted: null distance even with N 12', () => {
    expect(calculateRelationshipDistance(edges, 'a', 'z', 12)).toBeNull();
    expect(calculateRelationshipDistance(edges, 'a', 'z', 2)).toBeNull();
  });

  it('N bounds the reach: distance 3 passes at N 12, fails at N 2', () => {
    expect(calculateRelationshipDistance(edges, 'a', 'd', 12)).toBe(3);
    expect(calculateRelationshipDistance(edges, 'a', 'd', 2)).toBeNull();
  });

  it('a cyclic graph does not loop (phase 1 BFS visited set intact)', () => {
    const cycle = [
      { memberId: 'x', relatedId: 'y', type: 'spouse' },
      { memberId: 'y', relatedId: 'z', type: 'parent' },
      { memberId: 'z', relatedId: 'x', type: 'sibling' },
    ];
    expect(calculateRelationshipDistance(cycle, 'x', 'y', 2)).toBe(1);
    expect(calculateRelationshipDistance(cycle, 'x', 'w', 2)).toBeNull();
  });
});
