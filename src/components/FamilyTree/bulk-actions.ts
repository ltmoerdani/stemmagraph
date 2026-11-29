/**
 * Helper aksi massal tabel keluarga (v479-bulk).
 *
 * Modul murni tanpa React supaya bisa diuji langsung: perakitan CSV sesuai
 * RFC 4180 plus unduhan Blob lewat anchor. Aksi hapus massal tetap di
 * komponen karena butuh store dan konfirmasi pengguna.
 */

/** Urutan kolom ekspor; dipakai juga sebagai baris header CSV. */
export const CSV_COLUMNS = [
  'name',
  'nickname',
  'marga',
  'gender',
  'birthDate',
  'deathDate',
  'birthPlace',
  'isAlive',
] as const;

export type CsvColumn = (typeof CSV_COLUMNS)[number];

/**
 * Bentuk baris yang dibutuhkan ekspor: subset longgar FamilyMember.
 * birthDate/deathDate sengaja `unknown` karena sumber data bisa berupa
 * string ISO maupun objek event { date }.
 */
export interface CsvRowInput {
  name?: string | null;
  nickname?: string | null;
  marga?: string | null;
  gender?: string | null;
  birthDate?: unknown;
  deathDate?: unknown;
  birthPlace?: string | null;
  isAlive?: boolean | null;
}

/** RFC 4180: terminator baris CRLF. */
const CRLF = '\r\n';

/**
 * Kutip field bila mengandung pemisah, kutip ganda, atau baris baru,
 * lalu gandakan kutip ganda di dalamnya (RFC 4180 bagian 2.6-2.7).
 */
export function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Tanggal event bisa string ISO atau objek { date }; ambil apa adanya. */
function dateToString(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (value !== null && typeof value === 'object') {
    const date = (value as { date?: unknown }).date;
    if (typeof date === 'string') return date;
  }
  return '';
}

/** Nilai teks: string dipakai apa adanya, null/undefined jadi kosong. */
function textToString(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return '';
  return String(value);
}

/**
 * Rakit CSV lengkap (header + baris) dengan terminator CRLF.
 * Baris kosong tetap menghasilkan header saja supaya berkas tidak rusak.
 */
export function toCsv(rows: readonly CsvRowInput[]): string {
  const lines: string[] = [CSV_COLUMNS.join(',')];

  for (const row of rows) {
    const fields = [
      textToString(row.name),
      textToString(row.nickname),
      textToString(row.marga),
      textToString(row.gender),
      dateToString(row.birthDate),
      dateToString(row.deathDate),
      textToString(row.birthPlace),
      typeof row.isAlive === 'boolean' ? String(row.isAlive) : '',
    ];
    lines.push(fields.map(escapeCsvField).join(','));
  }

  return lines.join(CRLF) + CRLF;
}

/** Nama berkas unduhan: prefiks aman + tanggal lokal YYYY-MM-DD. */
export function csvFileName(now: Date = new Date(), prefix = 'anggota-terpilih'): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${prefix}-${year}-${month}-${day}.csv`;
}

/**
 * Unduh CSV sebagai Blob lewat anchor sementara. BOM UTF-8 ditambahkan di
 * sini (bukan di toCsv) agar helper murni tetap bebas byte tak terlihat.
 * Lingkungan tanpa URL.createObjectURL (mis. jsdom) dilempar sebagai Error
 * agar pemanggil bisa menampilkan pesan gagal, bukan diam-diam sukses.
 */
export function downloadCsv(csv: string, fileName: string): void {
  const createObjectUrl = typeof URL !== 'undefined' ? URL.createObjectURL : undefined;
  if (typeof createObjectUrl !== 'function') {
    throw new Error('URL.createObjectURL tidak tersedia di lingkungan ini.');
  }

  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = createObjectUrl.call(URL, blob);

  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  }
}
