// Test v169-iii: expandAliasQuery and searchWithAliases in search-filter.ts.
// Canonical labels refer to kinship-labels.ts: 'kakek' -> 'kakek nenek',
// 'cicit' -> 'keturunan (3 generasi)', 'anak' -> 'anak' (label == query).
import { describe, it, expect } from 'vitest';
import {
  applySearchFilter,
  expandAliasQuery,
  searchWithAliases,
  type SearchMember,
} from './search-filter';

function member(partial: Partial<SearchMember> & { id: string }): SearchMember {
  return {
    name: partial.id,
    nickname: null,
    profession: null,
    currentLocation: null,
    birthPlace: null,
    birthDate: null,
    deathDate: null,
    gender: 'U',
    generation: 1,
    ...partial,
  };
}

const base: SearchMember[] = [
  member({ id: 'm1', name: 'Cucu Budi' }),
  member({ id: 'm2', name: 'Nenek Sari' }),
  member({ id: 'm3', name: 'Kakek Nenek Family', birthPlace: 'Bandung' }),
  member({ id: 'm4', name: 'Sepupu Andi' }),
  member({ id: 'm5', name: 'Anak Wati' }),
  member({ id: 'm6', name: 'Budi Santoso', birthPlace: 'Jakarta' }),
];

describe('expandAliasQuery', () => {
  it('lemma anak: the canonical label equals the query so there is no duplicate', () => {
    expect(expandAliasQuery('anak')).toEqual(['anak']);
  });

  it('lemma kakek: returns [original, canonical label] in stable order', () => {
    expect(expandAliasQuery('kakek')).toEqual(['kakek', 'kakek nenek']);
  });

  it('lemma cicit (depth 3): the label carries the depth of 3 generations', () => {
    expect(expandAliasQuery('cicit')).toEqual(['cicit', 'keturunan (3 generasi)']);
  });

  it('an unrecognized query returns with no extra label', () => {
    expect(expandAliasQuery('bukan-alias')).toEqual(['bukan-alias']);
  });

  it('empty query consistent: [query] without expansion', () => {
    expect(expandAliasQuery('')).toEqual(['']);
    expect(expandAliasQuery('   ')).toEqual(['   ']);
  });

  it('case-insensitive: KAKEK is recognized, [original, label] order preserved', () => {
    expect(expandAliasQuery('KAKEK')).toEqual(['KAKEK', 'kakek nenek']);
  });

  it('determinism: calling twice yields an identical array', () => {
    const a = expandAliasQuery('misan');
    const b = expandAliasQuery('misan');
    expect(a).toEqual(b);
    expect(a).toEqual(['misan', 'sepupu']);
  });

  it('a random long query produces no wild expansion', () => {
    const noisy = 'zx qwv keren-sekali 12345 kakekzilla';
    expect(expandAliasQuery(noisy)).toEqual([noisy]);
  });
});

describe('searchWithAliases', () => {
  it('pure expansion: the query kakek finds a member named with the canonical label', () => {
    const result = searchWithAliases(base, 'kakek');
    expect(result.map((m) => m.id)).toEqual(['m3']);
  });

  it('a regional lemma finds the canonical label: misan finds Sepupu Andi', () => {
    const result = searchWithAliases(base, 'misan');
    expect(result.map((m) => m.id)).toEqual(['m4']);
  });

  it('phrase expansion: datuk nenek finds a member named Nenek moyang Arsip', () => {
    const members = [
      ...base,
      member({ id: 'm7', name: 'Nenek moyang Arsip' }),
    ];
    const result = searchWithAliases(members, 'datuk nenek');
    expect(result.map((m) => m.id)).toEqual(['m7']);
  });

  it('dedup: a member matching both the original query and the label appears only once', () => {
    const result = searchWithAliases(base, 'kakek');
    const ids = result.map((m) => m.id);
    expect(ids.filter((id) => id === 'm3')).toHaveLength(1);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('a non-alias query behaves identically to applySearchFilter', () => {
    expect(searchWithAliases(base, 'budi')).toEqual(applySearchFilter(base, 'budi'));
    expect(searchWithAliases(base, '')).toEqual(applySearchFilter(base, ''));
  });

  it('combined options.birthPlace still works together with alias expansion', () => {
    const result = searchWithAliases(base, 'kakek', { birthPlace: 'Bandung' });
    expect(result.map((m) => m.id)).toEqual(['m3']);
  });

  it('result order is deterministic across identical calls', () => {
    const a = searchWithAliases(base, 'kakek');
    const b = searchWithAliases(base, 'kakek');
    expect(a.map((m) => m.id)).toEqual(b.map((m) => m.id));
  });

  it('first-seen: the original query candidate is ordered before the label', () => {
    // 'Kakek Nenek Family' matches both candidates; still once, positioned from
    // the first candidate ('kakek').
    const result = searchWithAliases(base, 'kakek');
    expect(result[0].id).toBe('m3');
  });
});
