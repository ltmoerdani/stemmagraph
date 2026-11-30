import { describe, expect, it } from 'vitest';

import {
  isSameMarga,
  normalizeMarga,
  suggestMargaValues,
  type LeksikonEntry,
} from './leksikon-bank';

function entryWithMarga(lemma: string, margaNote?: string): LeksikonEntry {
  return { lemma, dictionaryRecorded: false, sources: [], margaNote };
}

describe('leksikon-marga-normalize', () => {
  it('case 1: normalizeMarga drops spaces at both ends', () => {
    expect(normalizeMarga('  Ginting\t')).toBe('Ginting');
    expect(normalizeMarga('Karo Karo')).toBe('Karo Karo');
  });

  it('case 2: normalizeMarga folds double spaces into one without changing case', () => {
    expect(normalizeMarga('perangin   angin')).toBe('perangin angin');
    expect(normalizeMarga('Perangin-ANGIN')).toBe('Perangin-ANGIN');
  });

  it('case 3: case-insensitive isSameMarga treats Perangin-angin as equal to perangin-angin', () => {
    expect(isSameMarga('Perangin-angin', 'perangin-angin')).toBe(true);
  });

  it('case 4: isSameMarga treats double spaces as equivalent to the hyphenated form', () => {
    expect(isSameMarga('Perangin-angin', 'perangin  angin')).toBe(true);
  });

  it('case 5: isSameMarga is false when either side is undefined', () => {
    expect(isSameMarga(undefined, 'Ginting')).toBe(false);
    expect(isSameMarga('Ginting', undefined)).toBe(false);
    expect(isSameMarga(undefined, undefined)).toBe(false);
  });

  it('case 6: isSameMarga is false when either side is empty or whitespace only', () => {
    expect(isSameMarga('', 'Ginting')).toBe(false);
    expect(isSameMarga('   ', 'Ginting')).toBe(false);
    expect(isSameMarga('Ginting', '')).toBe(false);
  });

  it('case 7: isSameMarga is false for different margas', () => {
    expect(isSameMarga('Siregar', 'Ginting')).toBe(false);
    expect(isSameMarga('Karo Karo', 'Karokaro')).toBe(false);
  });

  it('case 8: an input marga that isSameMarga with one of the suggestions is detected', () => {
    const entries: LeksikonEntry[] = [
      entryWithMarga('duman', 'Perangin-angin'),
      entryWithMarga('kalimbubu', 'Ginting'),
    ];
    const saran = suggestMargaValues(entries);
    const inputRancu = '  perangin   angin ';
    expect(saran.some((s) => isSameMarga(inputRancu, s))).toBe(true);
    expect(saran.some((s) => isSameMarga('siregar', s))).toBe(false);
  });
});
