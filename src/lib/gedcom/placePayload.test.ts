import { describe, expect, it } from 'vitest';
import { placePayload } from './placePayload';

const c = (...codes: number[]) => String.fromCodePoint(...codes);

describe('placePayload', () => {
  it('trims both ends', () => {
    expect(placePayload('  Surabaya  ')).toBe('Surabaya');
  });

  it('collapses double internal spaces into a single space', () => {
    expect(placePayload('Jakarta  Selatan')).toBe('Jakarta Selatan');
    expect(placePayload('Bandung     Barat')).toBe('Bandung Barat');
  });

  it('tabs and newlines are cleaned into a single space', () => {
    expect(placePayload('Jakarta\tSelatan')).toBe('Jakarta Selatan');
    expect(placePayload('Yogyakarta\nDKI')).toBe('Yogyakarta DKI');
    expect(placePayload('A\r\nB')).toBe('A B');
  });

  it('control characters (Cc) are stripped', () => {
    expect(placePayload(`Bekasi${c(0x00)}Timur`)).toBe('BekasiTimur');
    expect(placePayload(`Depok${c(0x01)}Kota`)).toBe('DepokKota');
    expect(placePayload(`Bogor${c(0x1f)}Barat`)).toBe('BogorBarat');
    expect(placePayload(`Tangerang${c(0x7f)}Selatan`)).toBe('TangerangSelatan');
  });

  it('control characters (Cf, format) are stripped', () => {
    expect(placePayload(`Medan${c(0x200b)}Kota`)).toBe('MedanKota');
    expect(placePayload(`Semarang${c(0x00ad)}Timur`)).toBe('SemarangTimur');
  });

  it('a single @ is escaped to @@', () => {
    expect(placePayload('Kota@Baru')).toBe('Kota@@Baru');
  });

  it('input @@ jadi @@@@', () => {
    expect(placePayload('@@')).toBe('@@@@');
    expect(placePayload('A@@B')).toBe('A@@@@B');
  });

  it('an empty string returns undefined', () => {
    expect(placePayload('')).toBeUndefined();
  });

  it('whitespace only returns undefined', () => {
    expect(placePayload('   ')).toBeUndefined();
    expect(placePayload('\t\n')).toBeUndefined();
  });

  it('non-ASCII unicode is unchanged', () => {
    expect(placePayload('Kab. Sléman')).toBe('Kab. Sléman');
    expect(placePayload('Þórhallur Syðrugøta')).toBe('Þórhallur Syðrugøta');
  });

  it('normal values are unchanged', () => {
    expect(placePayload('Surabaya')).toBe('Surabaya');
    expect(placePayload('Kec. Sukajadi, Kota Bandung')).toBe('Kec. Sukajadi, Kota Bandung');
  });
});
