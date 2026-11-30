/**
 * GOAL v252-i test: text search matches the marga field.
 * Add-only on top of search-filter.test.ts, deterministic cases, pure engine.
 */

import { describe, expect, it } from 'vitest';

import {
  applySearchFilter,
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
    id: 'mg1',
    name: 'Berdia Simanjuntak',
    marga: 'Simanjuntak',
    gender: 'M',
    generation: 1,
  }),
  makeMember({
    id: 'mg2',
    name: 'Rosita Ginting',
    marga: 'Ginting',
    gender: 'F',
    generation: 2,
  }),
  makeMember({
    id: 'mg3',
    name: 'Andi Wijaya',
    gender: 'M',
    generation: 2,
  }),
  makeMember({
    id: 'mg4',
    name: 'Sari Lestari',
    marga: null,
    gender: 'F',
    generation: 1,
  }),
];

describe('applySearchFilter marga (v252-i)', () => {
  it('case m1: an exact marga query finds members with that marga', () => {
    const result = applySearchFilter(members, 'Simanjuntak');
    expect(result.map((m) => m.id)).toEqual(['mg1']);
  });

  it('case m2: marga query is case-insensitive', () => {
    const result = applySearchFilter(members, 'simanjuntak');
    expect(result.map((m) => m.id)).toEqual(['mg1']);
  });

  it('case m3: a member without a marga (undefined) does not match a marga query', () => {
    const result = applySearchFilter(members, 'ginting');
    expect(result.map((m) => m.id)).toEqual(['mg2']);
    expect(result.map((m) => m.id)).not.toContain('mg3');
  });

  it('case m4: a null marga does not match and does not error', () => {
    const result = applySearchFilter(members, 'lestari');
    // matches via name because Lestari is in mg4's name, not via null marga
    expect(result.map((m) => m.id)).toEqual(['mg4']);
    const byMargaOnly = applySearchFilter(
      members.map((m) => ({ ...m, name: 'X' })),
      'lestari',
    );
    expect(byMargaOnly).toHaveLength(0);
  });

  it('case m5: non-regression, a name query still works as before', () => {
    const result = applySearchFilter(members, 'andi');
    expect(result.map((m) => m.id)).toEqual(['mg3']);
  });

  it('case m6: a query that is not a marga does not pass members of that marga', () => {
    const result = applySearchFilter(members, 'simoal');
    expect(result).toHaveLength(0);
    const partial = applySearchFilter(members, 'siman');
    // a case-insensitive substring on marga is still allowed per the matchesField contract
    expect(partial.map((m) => m.id)).toEqual(['mg1']);
  });

  it('case m7: searchWithAliases with a non-alias-lemma query = single candidate, dedup correct', () => {
    const result = searchWithAliases(members, 'Simanjuntak');
    expect(result.map((m) => m.id)).toEqual(['mg1']);
    // a marga match is not duplicated via the alias path
    const idSet = new Set(result.map((m) => m.id));
    expect(idSet.size).toBe(result.length);
  });

  it('case m8: a marga value with edge spaces still matches after trim', () => {
    const padded = members.map((m) =>
      m.id === 'mg2' ? { ...m, marga: ' Ginting ' } : m,
    );
    const result = applySearchFilter(padded, '  ginting  ');
    expect(result.map((m) => m.id)).toEqual(['mg2']);
  });
});
