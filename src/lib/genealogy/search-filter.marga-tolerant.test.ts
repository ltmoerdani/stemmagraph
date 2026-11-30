/**
 * GOAL v252-iii test: orthography-tolerant marga search.
 * Add-only new testfile, deterministic cases, pure engine.
 * Non-regression: the v252-i cases in search-filter.marga.test.ts stay green
 * without changes to that file.
 */

import { describe, expect, it } from 'vitest';

import {
  applySearchFilter,
  matchesMargaTolerant,
  searchWithAliases,
  type SearchMember,
} from './search-filter';

function makeMember(overrides: Partial<SearchMember> & { id: string }): SearchMember {
  return {
    name: 'Tanpa Nama',
    gender: 'U',
    generation: 1,
    ...overrides,
  };
}

const members: SearchMember[] = [
  makeMember({
    id: 'mt1',
    name: 'Berdia Sembiring',
    marga: 'Sembiring Meliala',
    gender: 'M',
    generation: 1,
  }),
  makeMember({
    id: 'mt2',
    name: 'Serpas Ginting',
    marga: 'Sembiring',
    gender: 'F',
    generation: 2,
  }),
  makeMember({
    id: 'mt3',
    name: 'Dewanata Perangin',
    marga: 'Perangin-Angin',
    gender: 'M',
    generation: 2,
  }),
  makeMember({
    id: 'mt4',
    name: 'Rosalina Simanjuntak',
    marga: 'Simanjuntak',
    gender: 'F',
    generation: 1,
  }),
  makeMember({
    id: 'mt5',
    name: 'Tanpa Marga',
    marga: null,
    gender: 'U',
    generation: 3,
  }),
];

describe('matchesMargaTolerant (v252-iii)', () => {
  it('case t1: query Sembiring finds recorded Sembiring Meliala', () => {
    expect(matchesMargaTolerant('Sembiring Meliala', 'Sembiring')).toBe(true);
  });

  it('case t2: reverse direction, query Sembiring Meliala finds recorded Sembiring', () => {
    expect(matchesMargaTolerant('Sembiring', 'Sembiring Meliala')).toBe(true);
  });

  it('case t3: three Perangin Angin orthographies match the recorded Perangin-Angin', () => {
    expect(matchesMargaTolerant('Perangin-Angin', 'Perangin Angin')).toBe(true);
    expect(matchesMargaTolerant('Perangin-Angin', 'Perangin-angin')).toBe(true);
    expect(matchesMargaTolerant('Perangin-Angin', 'peranginangin')).toBe(true);
  });

  it('case t4: negative, marga with a different root yields nothing', () => {
    expect(matchesMargaTolerant('Simanjuntak', 'Ginting')).toBe(false);
    expect(matchesMargaTolerant('Ginting', 'Simanjuntak')).toBe(false);
  });

  it('case t5: a null or undefined marga does not match and does not error', () => {
    expect(matchesMargaTolerant(null, 'Ginting')).toBe(false);
    expect(matchesMargaTolerant(undefined, 'Ginting')).toBe(false);
    expect(matchesMargaTolerant('Ginting', null)).toBe(false);
    expect(matchesMargaTolerant('Ginting', undefined)).toBe(false);
    expect(matchesMargaTolerant(null, null)).toBe(false);
  });

  it('case t6: an empty or whitespace query does not pass via the marga path', () => {
    expect(matchesMargaTolerant('Ginting', '')).toBe(false);
    expect(matchesMargaTolerant('Ginting', '   ')).toBe(false);
    expect(matchesMargaTolerant('Ginting', '-')).toBe(false);
    expect(matchesMargaTolerant('', 'Ginting')).toBe(false);
  });

  it('case t7: double spaces and tidy capitalization still match', () => {
    expect(matchesMargaTolerant('SEMBIRING  MELIALA', 'sembiring meliala')).toBe(true);
    const result = applySearchFilter(members, 'sembiring  meliala');
    // two-way: mt1 matches the exact compound, mt2 matches via the reverse compact-key direction
    expect(result.map((m) => m.id)).toEqual(['mt1', 'mt2']);
  });

  it('case t8: searchWithAliases with a non-alias query, single candidate, dedup by id correct', () => {
    const result = searchWithAliases(members, 'Perangin Angin');
    expect(result.map((m) => m.id)).toEqual(['mt3']);
    const idSet = new Set(result.map((m) => m.id));
    expect(idSet.size).toBe(result.length);
  });
});

describe('applySearchFilter tolerant marga (v252-iii)', () => {
  it('case t9: query Sembiring finds mt1 via marga, not via name', () => {
    const byName = applySearchFilter(
      members.map((m) => ({ ...m, name: 'X' })),
      'Sembiring',
    );
    expect(byName.map((m) => m.id).sort()).toEqual(['mt1', 'mt2']);
  });

  it('case t10: a member without a marga does not match a marga query', () => {
    const result = applySearchFilter(members, 'Ginting Sembiring');
    expect(result.map((m) => m.id)).not.toContain('mt5');
  });

  it('case t11: non-regression, a name query still works as before', () => {
    const result = applySearchFilter(members, 'rosalina');
    expect(result.map((m) => m.id)).toEqual(['mt4']);
  });
});
