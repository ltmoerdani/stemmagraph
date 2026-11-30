/**
 * Test for the pure search-filter engine (GOAL v150 phase i).
 * All cases deterministic: identical input yields identical output.
 */

import { describe, expect, it } from 'vitest';

import {
  applySearchFilter,
  filterAndSort,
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
    id: 'm1',
    name: 'Budi Santoso',
    nickname: 'Budi',
    profession: 'Guru',
    currentLocation: 'Bandung',
    birthPlace: 'Bandung',
    gender: 'M',
    generation: 1,
    birthDate: '1950-01-01',
  }),
  makeMember({
    id: 'm2',
    name: 'Siti Rahayu',
    nickname: 'Iti',
    profession: 'Dokter',
    currentLocation: 'Surabaya',
    birthPlace: 'Solo',
    gender: 'F',
    generation: 2,
    birthDate: '1975-05-10',
    deathDate: '2020-08-01',
  }),
  makeMember({
    id: 'm3',
    name: 'Andi Wijaya',
    profession: 'guru ngaji',
    currentLocation: 'bandung timur',
    birthPlace: 'Bandung',
    gender: 'X',
    generation: 2,
    birthDate: '1980-03-15',
  }),
  makeMember({
    id: 'm4',
    name: 'Rina Mala',
    profession: 'Perawat',
    currentLocation: 'Yogyakarta',
    birthPlace: 'Kediri',
    gender: 'U',
    generation: 3,
  }),
];

describe('applySearchFilter', () => {
  it('case 1: an empty query returns all members', () => {
    expect(applySearchFilter(members, '')).toHaveLength(4);
    expect(applySearchFilter(members, '   ')).toHaveLength(4);
  });

  it('case 2: the query matches name', () => {
    const result = applySearchFilter(members, 'Santoso');
    expect(result.map((m) => m.id)).toEqual(['m1']);
  });

  it('case 3: the query matches profession', () => {
    const result = applySearchFilter(members, 'Dokter');
    expect(result.map((m) => m.id)).toEqual(['m2']);
  });

  it('case 4: the query matches currentLocation', () => {
    const result = applySearchFilter(members, 'Yogyakarta');
    expect(result.map((m) => m.id)).toEqual(['m4']);
  });

  it('case 5: the query matches nickname', () => {
    const result = applySearchFilter(members, 'Iti');
    expect(result.map((m) => m.id)).toEqual(['m2']);
  });

  it('case 6: search is case-insensitive', () => {
    const result = applySearchFilter(members, 'budi');
    expect(result.map((m) => m.id)).toEqual(['m1']);
  });

  it('case 7: birthPlace filter is a case-insensitive substring', () => {
    const result = applySearchFilter(members, '', { birthPlace: 'band' });
    expect(result.map((m) => m.id)).toEqual(['m1', 'm3']);
  });

  it('case 8: gender filter X and U', () => {
    const genderX = applySearchFilter(members, '', { gender: 'X' });
    expect(genderX.map((m) => m.id)).toEqual(['m3']);
    const genderU = applySearchFilter(members, '', { gender: 'U' });
    expect(genderU.map((m) => m.id)).toEqual(['m4']);
  });

  it('case 9: generation filter', () => {
    const result = applySearchFilter(members, '', { generation: 2 });
    expect(result.map((m) => m.id)).toEqual(['m2', 'm3']);
  });

  it('case 10: isAlive true keeps only deathDate null', () => {
    const result = applySearchFilter(members, '', { isAlive: true });
    expect(result.map((m) => m.id)).toEqual(['m1', 'm3', 'm4']);
  });

  it('case 11: isAlive false keeps only a filled deathDate', () => {
    const result = applySearchFilter(members, '', { isAlive: false });
    expect(result.map((m) => m.id)).toEqual(['m2']);
  });

  it('case 12: multi-filter combination (query + birthPlace + isAlive)', () => {
    const result = applySearchFilter(members, 'a', {
      birthPlace: 'Bandung',
      isAlive: true,
    });
    // m1: 'Santoso' contains 'a', birthPlace Bandung, alive. m3: 'Andi', Bandung, alive.
    expect(result.map((m) => m.id)).toEqual(['m1', 'm3']);
  });

  it('case 13: deterministic, two calls with the same input yield the same result', () => {
    const first = applySearchFilter(members, 'a', { gender: 'M' });
    const second = applySearchFilter(members, 'a', { gender: 'M' });
    expect(first).toEqual(second);
    // Input is not mutated.
    expect(members).toHaveLength(4);
  });
});

describe('filterAndSort', () => {
  it('case 14: sortBy name asc alphabetical order (showAlive)', () => {
    const result = filterAndSort(members, {
      viewMode: 'showAlive',
      sortBy: 'name',
      sortDirection: 'asc',
    });
    expect(result.map((m) => m.name)).toEqual([
      'Andi Wijaya',
      'Budi Santoso',
      'Rina Mala',
    ]);
  });

  it('case 15: sortBy name desc reverses asc', () => {
    const result = filterAndSort(members, {
      viewMode: 'showAlive',
      sortBy: 'name',
      sortDirection: 'desc',
    });
    expect(result.map((m) => m.name)).toEqual([
      'Rina Mala',
      'Budi Santoso',
      'Andi Wijaya',
    ]);
  });

  it('case 16: sortBy birthDate asc, null dates at the end', () => {
    const result = filterAndSort(members, {
      viewMode: 'showAlive',
      sortBy: 'birthDate',
      sortDirection: 'asc',
    });
    expect(result.map((m) => m.id)).toEqual(['m1', 'm3', 'm4']);
  });

  it('case 17: viewMode selectedGeneration and showDeceased', () => {
    const gen2 = filterAndSort(members, {
      viewMode: 'selectedGeneration',
      generation: 2,
      sortBy: 'name',
      sortDirection: 'asc',
    });
    expect(gen2.map((m) => m.id)).toEqual(['m3', 'm2']);
    const deceased = filterAndSort(members, {
      viewMode: 'showDeceased',
      sortBy: 'name',
      sortDirection: 'asc',
    });
    expect(deceased.map((m) => m.id)).toEqual(['m2']);
  });

  it('case 18: deterministic, two filterAndSort calls with the same input yield the same result', () => {
    const options = {
      viewMode: 'showAlive' as const,
      sortBy: 'name' as const,
      sortDirection: 'asc' as const,
    };
    const first = filterAndSort(members, options);
    const second = filterAndSort(members, options);
    expect(first).toEqual(second);
  });
});
