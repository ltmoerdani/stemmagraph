/**
 * FamilyTable bulk action test helper (v479-bulk).
 *
 * Focus: RFC 4180 CSV assembly (header, quoting, CRLF) and the file name.
 * Node environment without a DOM; the Blob download is not tested here because
 * it depends on the browser's URL.createObjectURL.
 */
import { describe, it, expect } from 'vitest';
import {
  CSV_COLUMNS,
  csvFileName,
  escapeCsvField,
  toCsv,
  type CsvRowInput,
} from './bulk-actions';

const HEADER = 'name,nickname,marga,gender,birthDate,deathDate,birthPlace,isAlive';

const row = (partial: CsvRowInput): CsvRowInput => partial;

describe('toCsv', () => {
  it('the first row is the complete column header', () => {
    expect(CSV_COLUMNS.join(',')).toBe(HEADER);
    expect(toCsv([])).toBe(HEADER + '\r\n');
  });

  it('uses CRLF as the terminator for every row including the last one', () => {
    const csv = toCsv([
      row({ name: 'Budi', marga: 'Siregar', gender: 'M', isAlive: true }),
      row({ name: 'Ani', marga: 'Sitompul', gender: 'F', isAlive: false }),
    ]);

    const lines = csv.split('\r\n');
    // header + 2 rows + the leftover empty string after the last CRLF
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe(HEADER);
    expect(lines[1]).toBe('Budi,,Siregar,M,,,,true');
    expect(lines[2]).toBe('Ani,,Sitompul,F,,,,false');
    expect(lines[3]).toBe('');
  });

  it('quotes a field containing a comma', () => {
    expect(toCsv([row({ name: 'Siregar, Budi' })])).toContain('"Siregar, Budi"');
  });

  it('doubles double quotes inside a quoted field', () => {
    expect(toCsv([row({ nickname: 'si "Botak"' })])).toContain(',"si ""Botak""",');
  });

  it('quotes a field containing an LF or CR newline', () => {
    expect(toCsv([row({ name: 'Budi\nSantoso' })])).toContain('"Budi\nSantoso"');
    expect(toCsv([row({ name: 'Budi\rSantoso' })])).toContain('"Budi\rSantoso"');
  });

  it('normalizes string dates, event objects, and empty values', () => {
    const csv = toCsv([
      row({ name: 'Budi', birthDate: '1950-02-03', deathDate: { date: '1999-12-31' } }),
      row({ name: 'Ani' }),
    ]);
    const lines = csv.split('\r\n');
    expect(lines[1]).toBe('Budi,,,,1950-02-03,1999-12-31,,');
    expect(lines[2]).toBe('Ani,,,,,,,');
  });

  it('exports isAlive as true/false and empty when unknown', () => {
    const csv = toCsv([row({ name: 'Budi', isAlive: false }), row({ name: 'Ani' })]);
    expect(csv.split('\r\n')[1]).toBe('Budi,,,,,,,false');
    expect(csv.split('\r\n')[2]).toBe('Ani,,,,,,,');
  });

  it('exports birthPlace when available', () => {
    const csv = toCsv([row({ name: 'Budi', birthPlace: 'Kabanjahe, Tanah Karo' })]);
    expect(csv.split('\r\n')[1]).toBe('Budi,,,,,,"Kabanjahe, Tanah Karo",');
  });
});

describe('escapeCsvField', () => {
  it('leaves an ordinary field as-is', () => {
    expect(escapeCsvField('Siregar')).toBe('Siregar');
    expect(escapeCsvField('')).toBe('');
  });

  it('quotes and doubles quotes per RFC 4180', () => {
    expect(escapeCsvField('a,b')).toBe('"a,b"');
    expect(escapeCsvField('a"b')).toBe('"a""b"');
    expect(escapeCsvField('a\r\nb')).toBe('"a\r\nb"');
  });
});

describe('csvFileName', () => {
  it('uses a local date formatted YYYY-MM-DD', () => {
    expect(csvFileName(new Date(2026, 10, 5))).toBe('anggota-terpilih-2026-11-05.csv');
    expect(csvFileName(new Date(2026, 0, 9), 'pilihan')).toBe('pilihan-2026-01-09.csv');
  });
});
