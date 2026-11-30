import { describe, expect, it } from 'vitest';

import {
  MARGA_VARIAN_EQUIV,
  isSameMarga,
  varianEquiv,
} from '../leksikon-bank';
import {
  applySearchFilter,
  type SearchMember,
} from '../search-filter';

function member(id: string, marga?: string): SearchMember {
  return {
    id,
    name: `Anggota ${id}`,
    marga: marga ?? null,
    gender: 'M',
    generation: 1,
  };
}

describe('marga-varian-equiv', () => {
  it('case 1: compact compound Peranginangin matches Perangin-angin in both directions in search', () => {
    const members1 = [member('m1', 'Perangin-angin')];
    expect(applySearchFilter(members1, 'Peranginangin', {}).map((m) => m.id)).toEqual(['m1']);
    const members2 = [member('m2', 'Peranginangin')];
    expect(applySearchFilter(members2, 'Perangin-angin', {}).map((m) => m.id)).toEqual(['m2']);
    expect(varianEquiv('Perangin-angin')).toContain('Peranginangin');
    expect(varianEquiv('Peranginangin')).toContain('Peranginangin');
  });

  it('case 2: Galingging and Sigalingging match each other in both directions in text search', () => {
    const members = [member('m1', 'Sigalingging'), member('m2', 'Karo')];
    const hasil = applySearchFilter(members, 'Galingging', {});
    expect(hasil.map((m) => m.id)).toEqual(['m1']);
    const members2 = [member('m3', 'Galingging'), member('m4', 'Karo')];
    const hasil2 = applySearchFilter(members2, 'Sigalingging', {});
    expect(hasil2.map((m) => m.id)).toEqual(['m3']);
  });

  it('case 3: the marga filter option recognizes the Galingging variant vs recorded Sigalingging', () => {
    const members = [member('m1', 'Sigalingging'), member('m2', 'Ginting')];
    const hasil = applySearchFilter(members, '', { marga: 'Galingging' });
    expect(hasil.map((m) => m.id)).toEqual(['m1']);
  });

  it('case 4: NEGATIVE lock, Garingging is NOT equal to Sigalingging', () => {
    const members = [member('m1', 'Sigalingging')];
    const hasil = applySearchFilter(members, 'Garingging', {});
    expect(hasil).toHaveLength(0);
    expect(applySearchFilter(members, '', { marga: 'Garingging' })).toHaveLength(0);
  });

  it('case 5: NEGATIVE lock, Garingging is NOT equal to Galingging', () => {
    const members = [member('m1', 'Galingging')];
    const hasil = applySearchFilter(members, 'Garingging', {});
    expect(hasil).toHaveLength(0);
  });

  it('case 6: NEGATIVE, Gultom is NOT equal to Gurning', () => {
    const members = [member('m1', 'Gultom'), member('m2', 'Gurning')];
    expect(applySearchFilter(members, 'Gultom', {}).map((m) => m.id)).toEqual(['m1']);
    expect(applySearchFilter(members, 'Gurning', {}).map((m) => m.id)).toEqual(['m2']);
  });

  it('case 7: varianEquiv for input without a group returns its own compact compound', () => {
    expect(varianEquiv('Sembiring')).toEqual(['Sembiring']);
    expect(varianEquiv('Perangin-angin')).toEqual(['Peranginangin']);
    expect(varianEquiv('Perangin Angin')).toEqual(['PeranginAngin']);
  });

  it('case 8: varianEquiv for a group returns the other variants plus the compact form', () => {
    const hasil = varianEquiv('Galingging');
    expect(hasil).toContain('Sigalingging');
    expect(hasil).toContain('Galingging');
    const hasil2 = varianEquiv('sigalingging');
    expect(hasil2).toContain('Galingging');
  });

  it('case 9: case-insensitive across every layer', () => {
    expect(isSameMarga(varianEquiv('GALINGGING')[0], 'sigalingging')).toBe(true);
    const members = [member('m1', 'sigalingging')];
    expect(applySearchFilter(members, 'GALINGGING', {})).toHaveLength(1);
  });

  it('case 10: empty, undefined, and whitespace guard is safe', () => {
    expect(varianEquiv(undefined)).toEqual([]);
    expect(varianEquiv('')).toEqual([]);
    expect(varianEquiv('   ')).toEqual([]);
    const members = [member('m1', 'Sigalingging')];
    expect(applySearchFilter(members, '', {})).toHaveLength(1);
  });

  it('case 11: non-regression, isSameMarga\'s old hyphen and space behavior is unchanged', () => {
    expect(isSameMarga('Perangin-angin', 'perangin-angin')).toBe(true);
    expect(isSameMarga('Perangin-angin', 'perangin  angin')).toBe(true);
    expect(isSameMarga(undefined, 'Ginting')).toBe(false);
    expect(isSameMarga('', 'Ginting')).toBe(false);
  });

  it('case 12: the seed holds exactly the Galingging Sigalingging pair without Garingging', () => {
    expect(MARGA_VARIAN_EQUIV).toHaveLength(1);
    expect(MARGA_VARIAN_EQUIV[0]).toContain('Galingging');
    expect(MARGA_VARIAN_EQUIV[0]).toContain('Sigalingging');
    const semua = MARGA_VARIAN_EQUIV.flat();
    expect(semua).not.toContain('Garingging');
  });
});
