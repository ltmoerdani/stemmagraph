// Test v178-ii: characterization of alias query expansion on phase-3 and collective
// lemmas (kinship-aliases.ts rev notes 398 plus 416 plus 417). Complements
// search-filter.alias.test.ts (v169-iii) without duplicating cases.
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
  member({ id: 'a1', name: 'Aki Ruma' }),
  member({ id: 'e1', name: 'Eyang Putri' }),
  member({ id: 'b1', name: 'Mbah Dadi' }),
  member({ id: 'n1', name: 'Nini Theng' }),
  member({ id: 'm1', name: 'Misan Uning' }),
  member({ id: 'p1', name: 'Poyang Sanga' }),
  member({ id: 'k1', name: 'Karuhun Urang' }),
  member({ id: 'g1', name: 'Kakek Nenek Tua' }),
  member({ id: 'c1', name: 'Keturunan Tiga' }),
  member({ id: 'x1', name: 'Tanpa Nama Khusus' }),
];

describe('expandAliasQuery phase ii: regional and collective lemmas', () => {
  it('empty and whitespace query returns identity without expansion', () => {
    expect(expandAliasQuery('')).toEqual(['']);
    expect(expandAliasQuery('   ')).toEqual(['   ']);
  });

  it('a non-alias query returns a single candidate', () => {
    expect(expandAliasQuery('gadungan-zz')).toEqual(['gadungan-zz']);
  });

  it('the national standard label sepupu is not expanded', () => {
    expect(expandAliasQuery('sepupu')).toEqual(['sepupu']);
  });

  it('the collective lemma nenek moyang is self-labeled so a single candidate', () => {
    expect(expandAliasQuery('nenek moyang')).toEqual(['nenek moyang']);
  });

  it('aki Sundanese: two candidates [original, kakek nenek]', () => {
    expect(expandAliasQuery('aki')).toEqual(['aki', 'kakek nenek']);
  });

  it('eyang Javanese honorific: two candidates [original, kakek nenek]', () => {
    expect(expandAliasQuery('eyang')).toEqual(['eyang', 'kakek nenek']);
  });

  it('mbah Javanese: two candidates [original, kakek nenek]', () => {
    expect(expandAliasQuery('mbah')).toEqual(['mbah', 'kakek nenek']);
  });

  it('nini multi-region: two candidates [original, kakek nenek]', () => {
    expect(expandAliasQuery('nini')).toEqual(['nini', 'kakek nenek']);
  });

  it('misan Sundanese: two candidates [original, sepupu]', () => {
    expect(expandAliasQuery('misan')).toEqual(['misan', 'sepupu']);
  });

  it('poyang depth 4: the label carries the ancestor depth (4 generations)', () => {
    expect(expandAliasQuery('poyang')).toEqual(['poyang', 'nenek moyang (4 generasi)']);
  });

  it('collective karuhun without regional metadata still expands to nenek moyang', () => {
    expect(expandAliasQuery('karuhun')).toEqual(['karuhun', 'nenek moyang']);
  });

  it('buyut honest characterization: the two-way KBBI renders as a descent label at depth 3', () => {
    expect(expandAliasQuery('buyut')).toEqual(['buyut', 'keturunan (3 generasi)']);
  });

  it('case-insensitive AKI: the original candidate is kept, the standard label lowercase', () => {
    expect(expandAliasQuery('AKI')).toEqual(['AKI', 'kakek nenek']);
  });

  it('space normalization: the original candidate verbatim, the label still recognized', () => {
    expect(expandAliasQuery('  aki  ')).toEqual(['  aki  ', 'kakek nenek']);
  });

  it('poyang determinism: two identical calls', () => {
    const a = expandAliasQuery('poyang');
    const b = expandAliasQuery('poyang');
    expect(a).toEqual(b);
  });
});

describe('searchWithAliases phase ii: first-seen dedup and combination', () => {
  it('aki finds lemma names then label names, candidate order preserved', () => {
    const result = searchWithAliases(base, 'aki');
    expect(result.map((m) => m.id)).toEqual(['a1', 'g1']);
  });

  it('eyang and mbah: lemma match plus label match merged in candidate order', () => {
    expect(searchWithAliases(base, 'eyang').map((m) => m.id)).toEqual(['e1', 'g1']);
    expect(searchWithAliases(base, 'mbah').map((m) => m.id)).toEqual(['b1', 'g1']);
  });

  it('nini: lemma match plus label match merged', () => {
    expect(searchWithAliases(base, 'nini').map((m) => m.id)).toEqual(['n1', 'g1']);
  });

  it('misan finds Misan Uning', () => {
    expect(searchWithAliases(base, 'misan').map((m) => m.id)).toEqual(['m1']);
  });

  it('karuhun finds Karuhun Urang and Nenek moyang via the label', () => {
    const members = [...base, member({ id: 'k2', name: 'Nenek moyang Punden' })];
    expect(searchWithAliases(members, 'karuhun').map((m) => m.id)).toEqual(['k1', 'k2']);
  });

  it('buyut: the depth-3 label only matches names containing the whole label phrase', () => {
    const members = [...base, member({ id: 'c2', name: 'Keturunan (3 generasi) Simanjuntak' })];
    expect(searchWithAliases(members, 'buyut').map((m) => m.id)).toEqual(['c2']);
  });

  it('first-seen dedup: a member matching both candidates appears once at the earliest position', () => {
    const members = [
      member({ id: 'd1', name: 'Aki kakek nenek' }),
      member({ id: 'd2', name: 'Aki Lain' }),
    ];
    const result = searchWithAliases(members, 'aki');
    expect(result.map((m) => m.id)).toEqual(['d1', 'd2']);
    expect(new Set(result.map((m) => m.id)).size).toBe(result.length);
  });

  it('combined options.generation still applies to each candidate', () => {
    const members = [
      member({ id: 'q1', name: 'Aki Muda', generation: 2 }),
      member({ id: 'q2', name: 'Aki Tua', generation: 1 }),
    ];
    const result = searchWithAliases(members, 'aki', { generation: 1 });
    expect(result.map((m) => m.id)).toEqual(['q2']);
  });

  it('a non-alias query is identical to applySearchFilter including empty results', () => {
    expect(searchWithAliases(base, 'gadungan-zz')).toEqual(applySearchFilter(base, 'gadungan-zz'));
    expect(searchWithAliases(base, 'gadungan-zz')).toHaveLength(0);
  });

  it('result order is deterministic across identical calls', () => {
    const a = searchWithAliases(base, 'aki');
    const b = searchWithAliases(base, 'aki');
    expect(a.map((m) => m.id)).toEqual(b.map((m) => m.id));
  });
});
