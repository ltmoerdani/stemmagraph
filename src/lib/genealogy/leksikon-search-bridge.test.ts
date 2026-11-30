import { beforeEach, describe, expect, it } from 'vitest';
import {
  addEntry,
  getLeksikonBank,
  resetLeksikonBank,
  type LeksikonEntry,
} from './leksikon-bank';
import {
  expandQueryWithLeksikon,
  searchMembersWithLeksikon,
} from './leksikon-search-bridge';
import type { SearchMember } from './search-filter';

// Data anchor: seed bank (Batang without aliases, Kali Lumut with alias Eik Simawangon).
beforeEach(() => {
  resetLeksikonBank();
});

function member(partial: Partial<SearchMember> & { id: string; name: string }): SearchMember {
  return {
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

describe('expandQueryWithLeksikon', () => {
  it('case 1: an empty query and a whitespace-only query yield an empty array', () => {
    expect(expandQueryWithLeksikon('')).toEqual([]);
    expect(expandQueryWithLeksikon('   ')).toEqual([]);
  });

  it('case 2: an unknown query returns only the original query', () => {
    expect(expandQueryWithLeksikon('Sihaporas')).toEqual(['Sihaporas']);
  });

  it('case 3: a known lemma without aliases does not duplicate the original query', () => {
    expect(expandQueryWithLeksikon('Batang')).toEqual(['Batang']);
  });

  it('case 4: a lemma query yields the lemma plus the alias without duplicates', () => {
    expect(expandQueryWithLeksikon('Kali Lumut')).toEqual(['Kali Lumut', 'Eik Simawangon']);
  });

  it('case 5: an alias query yields the original query at index 0, then the lemma', () => {
    expect(expandQueryWithLeksikon('Eik Simawangon')).toEqual([
      'Eik Simawangon',
      'Kali Lumut',
    ]);
  });

  it('case 6: the pre-1947 spelling Loemoet returns the original query plus the bank form', () => {
    expect(expandQueryWithLeksikon('Loemoet')).toEqual([
      'Loemoet',
      'Kali Lumut',
      'Eik Simawangon',
    ]);
  });

  it('case 7: an AMBIGUOUS result returns only the original query (no silent choice)', () => {
    const kembar: LeksikonEntry = {
      lemma: 'Lumut Baru',
      alias: ['Eik Simawangon'],
      dictionaryRecorded: false,
      sources: [{ karya: 'tes', lokasi: 'tes', kutipan: 'tes' }],
    };
    const merged = addEntry(kembar);
    expect(merged.ok).toBe(true);
    expect(expandQueryWithLeksikon('Eik Simawangon')).toEqual(['Eik Simawangon']);
  });

  it('case 8: case-insensitive dedup, the original query stays verbatim at index 0', () => {
    // The original query is kept as is at index 0; the lemma 'Kali Lumut' counts as
    // a key duplicate of the original, so only the alias is added.
    expect(expandQueryWithLeksikon('  kali lumut ')).toEqual([
      '  kali lumut ',
      'Eik Simawangon',
    ]);
  });

  it('case 9: expansion results are deep copies, mutation does not damage the bank', () => {
    const terms = expandQueryWithLeksikon('Kali Lumut');
    terms.push('racun');
    expect(getLeksikonBank()).toHaveLength(7);
    expect(expandQueryWithLeksikon('Kali Lumut')).toHaveLength(2);
  });
});

describe('searchMembersWithLeksikon', () => {
  const members: SearchMember[] = [
    member({ id: 'm1', name: 'Si Toru Panjaitan' }),
    member({ id: 'm2', name: 'Lumut Siregar', nickname: 'Eik Simawangon' }),
    member({ id: 'm3', name: 'Budi Simatupang', gender: 'M' }),
  ];

  it('case 10: the search finds a member through an expanded alias the original query misses', () => {
    // 'Kali Lumut' does not occur in the m2 text, but the expanded alias 'Eik Simawangon' matches the nickname.
    const result = searchMembersWithLeksikon(members, 'Kali Lumut');
    expect(result.map((m) => m.id)).toEqual(['m2']);
  });

  it('case 11: a member matching several expansion terms still appears once (dedup by id)', () => {
    const ganda = member({ id: 'm4', name: 'Kali Lumut', nickname: 'Eik Simawangon' });
    const result = searchMembersWithLeksikon([...members, ganda], 'Kali Lumut');
    expect(result.filter((m) => m.id === 'm4')).toHaveLength(1);
  });

  it('case 12: an empty query behaves exactly like searchWithAliases, structured filters still apply', () => {
    const result = searchMembersWithLeksikon(members, '', { gender: 'M' });
    expect(result.map((m) => m.id)).toEqual(['m3']);
  });

  it('case 13: an unknown query behaves like an ordinary search (substring)', () => {
    const result = searchMembersWithLeksikon(members, 'budi');
    expect(result.map((m) => m.id)).toEqual(['m3']);
  });

  it('case 14: the AMBIGUOUS condition disables expansion so the alias member is not found', () => {
    const kembar: LeksikonEntry = {
      lemma: 'Lumut Baru',
      alias: ['Eik Simawangon'],
      dictionaryRecorded: false,
      sources: [{ karya: 'tes', lokasi: 'tes', kutipan: 'tes' }],
    };
    addEntry(kembar);
    const result = searchMembersWithLeksikon(members, 'Eik Simawangon');
    expect(result.map((m) => m.id)).toEqual(['m2']);
  });

  it('case 15: the isAlive filter is still evaluated on expansion results', () => {
    const almarhum = member({
      id: 'm5',
      name: 'Almarhum Toru',
      deathDate: '2001-01-01',
    });
    const result = searchMembersWithLeksikon([...members, almarhum], 'Toru', {
      isAlive: true,
    });
    expect(result.map((m) => m.id)).toEqual(['m1']);
  });

  it('case 16: result order is deterministic, following the first term seen', () => {
    const result = searchMembersWithLeksikon(members, 'Loemoet');
    expect(result.map((m) => m.id)).toEqual(['m2']);
  });
});
