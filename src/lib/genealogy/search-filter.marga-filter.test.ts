/**
 * GOAL v252-v test: single-dimensional marga filter via the suggestion dropdown.
 * Add-only new testfile, deterministic cases, pure engine.
 * Non-regression: other marga cases in search-filter.marga.test.ts and
 * search-filter.marga-tolerant.test.ts stay green without change.
 */

import { describe, expect, it } from 'vitest';

import {
  applySearchFilter,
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
    id: 'vf1',
    name: 'Berdia Sembiring',
    marga: 'Sembiring Meliala',
    gender: 'M',
    generation: 1,
  }),
  makeMember({
    id: 'vf2',
    name: 'Serpas Ginting',
    marga: 'Sembiring',
    gender: 'F',
    generation: 2,
  }),
  makeMember({
    id: 'vf3',
    name: 'Dewanata Perangin',
    marga: 'Perangin-Angin',
    gender: 'M',
  }),
  makeMember({
    id: 'vf4',
    name: 'Rosalina Simanjuntak',
    marga: 'Simanjuntak',
    gender: 'F',
    generation: 2,
  }),
  makeMember({
    id: 'vf5',
    name: 'Tanpa Marga',
    marga: null,
    gender: 'U',
    generation: 3,
  }),
];

describe('applySearchFilter marga option (v252-v)', () => {
  it('case f1: a single-marga filter finds only members of that marga', () => {
    const result = applySearchFilter(members, '', { marga: 'Simanjuntak' });
    expect(result.map((m) => m.id)).toEqual(['vf4']);
  });

  it('case f2: a text query combined with a marga filter applies as AND', () => {
    const result = applySearchFilter(members, 'serpas', { marga: 'Sembiring' });
    expect(result.map((m) => m.id)).toEqual(['vf2']);
  });

  it('case f3: an empty filter passes everything', () => {
    const result = applySearchFilter(members, '', { marga: '' });
    expect(result).toHaveLength(5);
  });

  it('case f4: resetting the filter (option removed) returns to all', () => {
    const withFilter = applySearchFilter(members, '', { marga: 'Sembiring' });
    expect(withFilter).toHaveLength(2);
    const reset = applySearchFilter(members, '', {});
    expect(reset).toHaveLength(5);
  });

  it('case f5: spelling variants fold, Peranginangin matches Perangin-Angin', () => {
    const result = applySearchFilter(members, '', { marga: 'Peranginangin' });
    expect(result.map((m) => m.id)).toEqual(['vf3']);
  });

  it('case f6: negative, a marga with no member yields empty', () => {
    const result = applySearchFilter(members, '', { marga: 'Karokaro' });
    expect(result).toHaveLength(0);
  });

  it('case f7: substring guard, the query Purba does not treat Karokaro Purba as a different marga', () => {
    const local = [
      makeMember({ id: 'f7a', name: 'A Karokaro', marga: 'Karokaro Purba' }),
      makeMember({ id: 'f7b', name: 'B Purba', marga: 'Purba' }),
    ];
    // The filter 'Purba' catches both via the tolerant two-way substring:
    // recorded 'Karokaro Purba' contains the query key 'purba' (the recorded
    // includes query direction) and the recorded key 'purba' equals the query.
    const result = applySearchFilter(local, '', { marga: 'Purba' });
    expect(result.map((m) => m.id)).toEqual(['f7a', 'f7b']);
  });

  it('case f8: non-regression of the old options, birthPlace and gender still work', () => {
    const byPlace = applySearchFilter(members, '', { birthPlace: 'kabanjahe' });
    expect(byPlace).toHaveLength(0);
    const byGender = applySearchFilter(members, '', { gender: 'F' });
    expect(byGender.map((m) => m.id)).toEqual(['vf2', 'vf4']);
  });
});
