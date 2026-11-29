/**
 * Test helper aksi massal FamilyTable (v479-bulk).
 *
 * Fokus: perakitan CSV RFC 4180 (header, kutip, CRLF) dan nama berkas.
 * Lingkungan node tanpa DOM; unduhan Blob tidak diuji di sini karena
 * bergantung pada URL.createObjectURL milik peramban.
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
  it('baris pertama adalah header kolom lengkap', () => {
    expect(CSV_COLUMNS.join(',')).toBe(HEADER);
    expect(toCsv([])).toBe(HEADER + '\r\n');
  });

  it('memakai CRLF sebagai terminator setiap baris termasuk baris terakhir', () => {
    const csv = toCsv([
      row({ name: 'Budi', marga: 'Siregar', gender: 'M', isAlive: true }),
      row({ name: 'Ani', marga: 'Sitompul', gender: 'F', isAlive: false }),
    ]);

    const lines = csv.split('\r\n');
    // header + 2 baris + sisa string kosong setelah CRLF terakhir
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe(HEADER);
    expect(lines[1]).toBe('Budi,,Siregar,M,,,,true');
    expect(lines[2]).toBe('Ani,,Sitompul,F,,,,false');
    expect(lines[3]).toBe('');
  });

  it('mengutip field yang memuat koma', () => {
    expect(toCsv([row({ name: 'Siregar, Budi' })])).toContain('"Siregar, Budi"');
  });

  it('menggandakan kutip ganda di dalam field berkutip', () => {
    expect(toCsv([row({ nickname: 'si "Botak"' })])).toContain(',"si ""Botak""",');
  });

  it('mengutip field yang memuat baris baru LF maupun CR', () => {
    expect(toCsv([row({ name: 'Budi\nSantoso' })])).toContain('"Budi\nSantoso"');
    expect(toCsv([row({ name: 'Budi\rSantoso' })])).toContain('"Budi\rSantoso"');
  });

  it('menormalkan tanggal string, objek event, dan nilai kosong', () => {
    const csv = toCsv([
      row({ name: 'Budi', birthDate: '1950-02-03', deathDate: { date: '1999-12-31' } }),
      row({ name: 'Ani' }),
    ]);
    const lines = csv.split('\r\n');
    expect(lines[1]).toBe('Budi,,,,1950-02-03,1999-12-31,,');
    expect(lines[2]).toBe('Ani,,,,,,,');
  });

  it('mengekspor isAlive sebagai true/false dan kosong bila tidak diketahui', () => {
    const csv = toCsv([row({ name: 'Budi', isAlive: false }), row({ name: 'Ani' })]);
    expect(csv.split('\r\n')[1]).toBe('Budi,,,,,,,false');
    expect(csv.split('\r\n')[2]).toBe('Ani,,,,,,,');
  });

  it('mengekspor birthPlace bila tersedia', () => {
    const csv = toCsv([row({ name: 'Budi', birthPlace: 'Kabanjahe, Tanah Karo' })]);
    expect(csv.split('\r\n')[1]).toBe('Budi,,,,,,"Kabanjahe, Tanah Karo",');
  });
});

describe('escapeCsvField', () => {
  it('membiarkan field biasa apa adanya', () => {
    expect(escapeCsvField('Siregar')).toBe('Siregar');
    expect(escapeCsvField('')).toBe('');
  });

  it('mengutip dan menggandakan kutip sesuai RFC 4180', () => {
    expect(escapeCsvField('a,b')).toBe('"a,b"');
    expect(escapeCsvField('a"b')).toBe('"a""b"');
    expect(escapeCsvField('a\r\nb')).toBe('"a\r\nb"');
  });
});

describe('csvFileName', () => {
  it('memakai tanggal lokal berformat YYYY-MM-DD', () => {
    expect(csvFileName(new Date(2026, 10, 5))).toBe('anggota-terpilih-2026-11-05.csv');
    expect(csvFileName(new Date(2026, 0, 9), 'pilihan')).toBe('pilihan-2026-01-09.csv');
  });
});
