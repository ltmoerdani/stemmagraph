import { beforeEach, describe, expect, it } from 'vitest';

import {
  addEntry,
  getLeksikonBank,
  lookupLeksikon,
  normalizeQuery,
  resetLeksikonBank,
  suggestMargaValues,
} from './leksikon-bank';

describe('leksikon-bank', () => {
  beforeEach(() => {
    resetLeksikonBank();
  });

  it('case 1: lookup by lemma', () => {
    expect(lookupLeksikon('Batang')?.lemma).toBe('Batang');
  });

  it('case 2: lookup by alias, direction 1 (Eik Simawangon resolves to Kali Lumut)', () => {
    expect(lookupLeksikon('Eik Simawangon')?.lemma).toBe('Kali Lumut');
  });

  it('case 3: lookup by alias, direction 2 (Kali Lumut resolves to the same entry)', () => {
    const a = lookupLeksikon('Kali Lumut');
    const b = lookupLeksikon('Eik Simawangon');
    expect(a).toBeDefined();
    expect(a).toEqual(b);
    expect(a?.alias).toEqual(['Eik Simawangon']);
  });

  it('case 4: unknown query and empty query return undefined', () => {
    expect(lookupLeksikon('tidak-ada')).toBeUndefined();
    expect(lookupLeksikon('   ')).toBeUndefined();
  });

  it('case 5: an entry without makna is still valid', () => {
    const res = addEntry({ lemma: 'Aek Nauli', dictionaryRecorded: false, sources: [] });
    expect(res.ok).toBe(true);
    const hit = lookupLeksikon('aek nauli');
    expect(hit?.lemma).toBe('Aek Nauli');
    expect(hit?.makna).toBeUndefined();
  });

  it('case 6: reject a duplicate lemma without an alias (guard)', () => {
    const res = addEntry({ lemma: 'Batang', makna: 'lain', dictionaryRecorded: true, sources: [] });
    expect(res).toEqual({ ok: false, error: 'duplicate-lemma', lemma: 'Batang' });
    expect(lookupLeksikon('Batang')?.makna).not.toBe('lain');
  });

  it("case 7: a lemma clashing with another entry's alias and without a connector is rejected", () => {
    const res = addEntry({ lemma: 'Eik Simawangon', dictionaryRecorded: false, sources: [] });
    expect(res.ok).toBe(false);
    expect(lookupLeksikon('Eik Simawangon')?.lemma).toBe('Kali Lumut');
  });

  it('case 8: a duplicate arriving through an alias is accepted as a new alias', () => {
    const res = addEntry({
      lemma: 'Kali Lumut',
      alias: ['Eik Simawangon', 'Aek Lumut'],
      dictionaryRecorded: false,
      sources: [],
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.merged).toBe(true);
    const hit = lookupLeksikon('Aek Lumut');
    expect(hit?.lemma).toBe('Kali Lumut');
    expect(hit?.alias).toEqual(['Eik Simawangon', 'Aek Lumut']);
  });

  it('case 9: sources structure (karya, lokasi, kutipan) on both seed entries', () => {
    const batang = lookupLeksikon('Batang');
    expect(batang?.sources).toHaveLength(2);
    expect(batang?.sources[0]).toEqual({
      karya: 'Tuuk, vol 2',
      lokasi: 'byte 445197, p. approx. 113',
      kutipan: "den stam van een' boom",
    });
    expect(batang?.sources[1].karya).toBe('Junghuhn 1847, vol 2');
    expect(batang?.sources[1].lokasi).toBe('byte 435544');
    expect(batang?.sources[1].kutipan).toContain('Hauptzufluss');
    const lumut = lookupLeksikon('Kali Lumut');
    expect(lumut?.sources[0].karya).toBe('notes 551');
    expect(lumut?.sources[0].lokasi).toBe('footnote Dolok-Eik, pp. 95-96');
  });

  it('case 10: dictionaryRecorded false is readable on both seed entries', () => {
    expect(lookupLeksikon('Batang')?.dictionaryRecorded).toBe(false);
    expect(lookupLeksikon('Kali Lumut')?.dictionaryRecorded).toBe(false);
  });

  it('case 11: query normalization trims, lowercases, and collapses double spaces', () => {
    expect(normalizeQuery('  Kali   LUMUT ')).toBe('kali lumut');
    expect(lookupLeksikon('  kali lumut  ')?.lemma).toBe('Kali Lumut');
    expect(lookupLeksikon('EIK SIMAWANGON')?.lemma).toBe('Kali Lumut');
  });

  it('case 12: lookup results are copies, mutation does not change the bank', () => {
    const hit = lookupLeksikon('Batang');
    if (hit) hit.sources.length = 0;
    expect(lookupLeksikon('Batang')?.sources).toHaveLength(2);
  });

  it('case 13: bengkila and silih lookups hit and makna is filled', () => {
    const bengkila = lookupLeksikon('bengkila');
    const silih = lookupLeksikon('silih');
    expect(bengkila?.lemma).toBe('bengkila');
    expect(bengkila?.makna).toContain('suami dari saudara bapak');
    expect(silih?.lemma).toBe('silih');
    expect(silih?.makna).toContain('saudara laki-laki dari istri');
  });

  it('case 14: lookup is insensitive to letter case and edge spaces', () => {
    expect(lookupLeksikon('  BENGKILA ')?.lemma).toBe('bengkila');
    expect(lookupLeksikon('Silih')?.lemma).toBe('silih');
  });

  it('case 15: bengkila and silih use no alias', () => {
    expect(lookupLeksikon('bengkila')?.alias).toBeUndefined();
    expect(lookupLeksikon('silih')?.alias).toBeUndefined();
  });

  it('case 16: dictionaryRecorded false on both new entries', () => {
    expect(lookupLeksikon('bengkila')?.dictionaryRecorded).toBe(false);
    expect(lookupLeksikon('silih')?.dictionaryRecorded).toBe(false);
  });

  it('case 17: at least 2 sources per entry, bengkila carries 3 sources', () => {
    expect(lookupLeksikon('bengkila')?.sources.length).toBeGreaterThanOrEqual(2);
    expect(lookupLeksikon('bengkila')?.sources).toHaveLength(3);
    expect(lookupLeksikon('silih')?.sources.length).toBeGreaterThanOrEqual(2);
  });

  it('case 18: bengkila quotes carry the key substring of each source', () => {
    const sources = lookupLeksikon('bengkila')?.sources ?? [];
    expect(sources[0].karya).toContain('KamusLengkap');
    expect(sources[0].kutipan).toContain('suami dari saudara bapak');
    expect(sources[1].karya).toContain('Rambe 2025');
    expect(sources[1].kutipan).toContain("Bengkila (the husband of the father's sister)");
    expect(sources[2].karya).toContain('Noviani 2025');
    expect(sources[2].kutipan).toContain('uncle, aunt, bengkila');
  });

  it('case 19: silih quotes carry the key substring of each source', () => {
    const sources = lookupLeksikon('silih')?.sources ?? [];
    expect(sources[0].karya).toContain('KamusLengkap');
    expect(sources[0].kutipan).toContain('saudara laki-laki dari istri');
    expect(sources[1].karya).toContain('Ginting 2017');
    expect(sources[1].kutipan).toContain('saudara dari istri');
  });

  it('case 20: duplicate lemmas bengkila and silih are rejected as duplicate-lemma', () => {
    const a = addEntry({ lemma: 'bengkila', dictionaryRecorded: false, sources: [] });
    const b = addEntry({ lemma: 'Silih', dictionaryRecorded: false, sources: [] });
    expect(a).toEqual({ ok: false, error: 'duplicate-lemma', lemma: 'bengkila' });
    expect(b).toEqual({ ok: false, error: 'duplicate-lemma', lemma: 'Silih' });
  });

  it('case 21: reset still carries bengkila and silih, added entries are gone', () => {
    addEntry({ lemma: 'Aek Nauli', dictionaryRecorded: false, sources: [] });
    resetLeksikonBank();
    expect(lookupLeksikon('bengkila')).toBeDefined();
    expect(lookupLeksikon('silih')).toBeDefined();
    expect(lookupLeksikon('Aek Nauli')).toBeUndefined();
  });

  it('case 22: older entries are unchanged after the empung seed', () => {
    const bank = getLeksikonBank();
    expect(bank).toHaveLength(7);
    expect(bank.map((e) => e.lemma)).toEqual([
      'Batang',
      'Kali Lumut',
      'bengkila',
      'silih',
      'empung',
      'nini ribu',
      'kela',
    ]);
    expect(bank[0].sources).toHaveLength(2);
    expect(bank[1].alias).toEqual(['Eik Simawangon']);
  });

  it('case 23: empung lookup hits, makna and dictionaryRecorded are filled', () => {
    const hit = lookupLeksikon('empung');
    expect(hit?.lemma).toBe('empung');
    expect(hit?.makna).toContain('kakek buyut');
    expect(hit?.dictionaryRecorded).toBe(false);
    expect(lookupLeksikon('  EMPUNG ')?.lemma).toBe('empung');
  });

  it('case 24: empung has 2 sources (Tuuk 1861 Bijvoegsel and Limbeng 2010)', () => {
    const sources = lookupLeksikon('empung')?.sources ?? [];
    expect(sources.length).toBeGreaterThanOrEqual(2);
    expect(sources).toHaveLength(2);
    expect(sources[0].karya).toContain('Tuuk 1861');
    expect(sources[1].karya).toContain('Limbeng');
  });

  it('case 25: empung quotes carry the verbatim key substring of each source', () => {
    const sources = lookupLeksikon('empung')?.sources ?? [];
    expect(sources[0].kutipan).toContain('voeg in');
    expect(sources[0].kutipan).toBe('voeg in : (empung)');
    expect(sources[0].lokasi).toContain('p. 543');
    expect(sources[1].kutipan).toContain('Empung (Karo Jahe: Nono, kakek buyut)');
    expect(sources[1].lokasi).toContain('perkade-kaden');
  });

  it('case 26: duplicate lemma empung is rejected as duplicate-lemma', () => {
    const res = addEntry({ lemma: 'Empung', makna: 'lain', dictionaryRecorded: true, sources: [] });
    expect(res).toEqual({ ok: false, error: 'duplicate-lemma', lemma: 'Empung' });
    expect(lookupLeksikon('empung')?.makna).not.toBe('lain');
  });

  it('case 27: reset still carries empung, added entries are gone', () => {
    addEntry({ lemma: 'Aek Nauli', dictionaryRecorded: false, sources: [] });
    resetLeksikonBank();
    expect(lookupLeksikon('empung')).toBeDefined();
    expect(lookupLeksikon('Aek Nauli')).toBeUndefined();
  });

  it('case 28: the seed grows by exactly 1 to 7, order and older entries intact', () => {
    const bank = getLeksikonBank();
    expect(bank).toHaveLength(7);
    expect(bank.map((e) => e.lemma)).toEqual([
      'Batang',
      'Kali Lumut',
      'bengkila',
      'silih',
      'empung',
      'nini ribu',
      'kela',
    ]);
    expect(bank[2].sources).toHaveLength(3);
    expect(bank[4].sources).toHaveLength(2);
    expect(bank[5].sources).toHaveLength(2);
  });

  it('case 29: nini ribu lookup hits, makna and dictionaryRecorded are filled', () => {
    const hit = lookupLeksikon('nini ribu');
    expect(hit?.lemma).toBe('nini ribu');
    expect(hit?.makna).toContain('panggilan terhadap nenek');
    expect(hit?.dictionaryRecorded).toBe(false);
    expect(lookupLeksikon('  NINI RIBU ')?.lemma).toBe('nini ribu');
  });

  it('case 30: nini ribu margaNote reads Perangin-angin', () => {
    expect(lookupLeksikon('nini ribu')?.margaNote).toBe('Perangin-angin');
  });

  it('case 31: nini ribu has at least 2 sources (KamusKaro.net and Limbeng)', () => {
    const sources = lookupLeksikon('nini ribu')?.sources ?? [];
    expect(sources.length).toBeGreaterThanOrEqual(2);
    expect(sources[0].karya).toContain('KamusKaro.net');
    expect(sources[1].karya).toContain('Limbeng');
    expect(sources[1].lokasi).toContain('22 March 2010');
  });

  it('case 32: the first nini ribu source quote carries the perangin-angin substring', () => {
    const sources = lookupLeksikon('nini ribu')?.sources ?? [];
    expect(sources[0].kutipan).toContain('perangin-angin');
    expect(sources[0].kutipan).toBe(
      'nini ribu adalah: panggilan terhadap nenek yang bermarga submarga perangin-angin',
    );
    expect(sources[1].kutipan).toBe('Beru Perangin-angin dipanggil Nini Ribu');
  });

  it('case 33: parity, older entries without margaNote stay valid (Batang)', () => {
    const batang = lookupLeksikon('Batang');
    expect(batang).toBeDefined();
    expect(batang?.margaNote).toBeUndefined();
  });

  it('case 34: duplicate lemma nini ribu is rejected as duplicate-lemma', () => {
    const res = addEntry({
      lemma: 'Nini Ribu',
      makna: 'lain',
      dictionaryRecorded: true,
      sources: [],
    });
    expect(res).toEqual({ ok: false, error: 'duplicate-lemma', lemma: 'Nini Ribu' });
    expect(lookupLeksikon('nini ribu')?.makna).not.toBe('lain');
  });

  it('case 35: getLeksikonBank length grows by exactly 1, from 6 to 7', () => {
    expect(getLeksikonBank()).toHaveLength(7);
  });



  it('case 36: lookup kela and Kela (normalized) hits, with makna and 3 sources', () => {
    const hit = lookupLeksikon('kela');
    expect(hit?.lemma).toBe('kela');
    expect(hit?.makna).toBe('menantu laki-laki (istilah kekerabatan Karo)');
    expect(hit?.dictionaryRecorded).toBe(false);
    expect(hit?.margaNote).toBeUndefined();
    expect(hit?.sources).toHaveLength(3);
    expect(lookupLeksikon('Kela ')?.lemma).toBe('kela');
  });

  it('case 37: homonym negative, kela bu does not resolve to any entry', () => {
    expect(lookupLeksikon('kela bu')).toBeUndefined();
    expect(lookupLeksikon('kela bu ')).toBeUndefined();
  });

  it('case 38: the suggestMargaValues guard surfaces nothing from the kela lemma', () => {
    const values = suggestMargaValues();
    expect(values).not.toContain('kela');
    expect(values).not.toContain('Kela');
    expect(values).toEqual(['Perangin-angin']);
  });

  it('case 39: verbatim quotes of the 3 kela sources (Ginting, Woollams, Jamparing and Rambe)', () => {
    const sources = lookupLeksikon('kela')?.sources ?? [];
    expect(sources).toHaveLength(3);
    expect(sources[0].karya).toContain('Ginting 2017');
    expect(sources[0].kutipan).toBe(
      'masing masing agar dapat menerima calon kela (menantu laki-laki) dan calon (menantu perempuan)',
    );
    expect(sources[1].karya).toContain('Woollams 1996');
    expect(sources[1].kutipan).toBe('kela ia : erkelakenca');
    expect(sources[2].karya).toContain('Jamparing dan Rambe 2025');
    expect(sources[2].kutipan).toBe(
      'Bere-bere mamana, one Kela mamina Sendalanen nandangi kalimbubu',
    );
  });

});
