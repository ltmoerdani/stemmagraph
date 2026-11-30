import { beforeEach, describe, expect, it } from 'vitest';

import {
  addEntry,
  resetLeksikonBank,
  suggestMargaValues,
  type LeksikonEntry,
} from './leksikon-bank';

function entryWithMarga(lemma: string, margaNote?: string): LeksikonEntry {
  return { lemma, dictionaryRecorded: false, sources: [], margaNote };
}

describe('leksikon-marga-suggest', () => {
  beforeEach(() => {
    resetLeksikonBank();
  });

  it('case 1: returns unique margaNote values sorted alphabetically', () => {
    addEntry(entryWithMarga('duman', 'Situmorang'));
    addEntry(entryWithMarga('kalimbubu', 'Ginting'));
    addEntry(entryWithMarga('beru', 'Sembiring'));
    expect(suggestMargaValues()).toEqual([
      'Ginting',
      'Perangin-angin',
      'Sembiring',
      'Situmorang',
    ]);
  });

  it('case 2: case-insensitive dedup, canonical form of the first entry wins', () => {
    addEntry(entryWithMarga('nenek ipar', 'perangin-angin'));
    addEntry(entryWithMarga('kale', 'PERANGIN-ANGIN'));
    expect(suggestMargaValues()).toEqual(['Perangin-angin']);
  });

  it('case 3: empty and whitespace values are dropped', () => {
    addEntry(entryWithMarga('tanpa-note'));
    addEntry(entryWithMarga('note-kosong', ''));
    addEntry(entryWithMarga('note-spasi', '   '));
    addEntry(entryWithMarga('note-valid', 'Karokaro'));
    expect(suggestMargaValues()).toEqual(['Karokaro', 'Perangin-angin']);
  });

  it('case 4: a bank with no margaNote returns an empty array', () => {
    expect(suggestMargaValues([])).toEqual([]);
    expect(
      suggestMargaValues([
        entryWithMarga('polos'),
        entryWithMarga('polos-dua', '   '),
      ]),
    ).toEqual([]);
  });

  it('case 5: deterministic after addEntry and resetLeksikonBank', () => {
    addEntry(entryWithMarga('senina', 'Siregar'));
    const withAdd = suggestMargaValues();
    expect(withAdd).toEqual(['Perangin-angin', 'Siregar']);
    expect(suggestMargaValues()).toEqual(withAdd);
    resetLeksikonBank();
    expect(suggestMargaValues()).toEqual(['Perangin-angin']);
  });

  it('case 6: space and hyphen variants fold via isSameMarga, first form wins', () => {
    addEntry(entryWithMarga('kale', 'Perangin-angin'));
    addEntry(entryWithMarga('duman', 'perangin  angin'));
    addEntry(entryWithMarga('beru', 'PERANGIN ANGIN'));
    addEntry(entryWithMarga('sibayak', 'Perangin-Angin'));
    expect(suggestMargaValues()).toEqual(['Perangin-angin']);
  });

  it('case 7: dedup before sort, canonical form used inside localeCompare', () => {
    addEntry(entryWithMarga('raja', 'ginting'));
    addEntry(entryWithMarga('pandega', 'GINTING'));
    addEntry(entryWithMarga('kerina', 'Siregar'));
    expect(suggestMargaValues()).toEqual([
      'ginting',
      'Perangin-angin',
      'Siregar',
    ]);
  });

  it('case 8: loose dedup works on the entries parameter directly', () => {
    const entries: LeksikonEntry[] = [
      entryWithMarga('x', 'Karo Karo'),
      entryWithMarga('y', 'karo karo'),
      entryWithMarga('z', 'Karo-Karo'),
    ];
    expect(suggestMargaValues(entries)).toEqual(['Karo Karo']);
  });
});
