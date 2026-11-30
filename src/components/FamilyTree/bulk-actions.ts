/**
 * Family table bulk action helper (v479-bulk).
 *
 * A pure module without React so it can be tested directly: RFC 4180 CSV
 * assembly plus a Blob download through an anchor. The bulk delete action stays in
 * the component because it needs the store and user confirmation.
 */

/** Export column order; also used as the CSV header row. */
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
 * Row shape needed by the export: a loose subset of FamilyMember.
 * birthDate/deathDate are deliberately `unknown` because the data source can be
 * an ISO string or an event object { date }.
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

/** RFC 4180: CRLF line terminator. */
const CRLF = '\r\n';

/**
 * Quote a field when it contains the delimiter, a double quote, or a newline,
 * then double the double quotes inside it (RFC 4180 sections 2.6-2.7).
 */
export function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** An event date can be an ISO string or an object { date }; take it as-is. */
function dateToString(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (value !== null && typeof value === 'object') {
    const date = (value as { date?: unknown }).date;
    if (typeof date === 'string') return date;
  }
  return '';
}

/** Text value: a string is used as-is, null/undefined becomes empty. */
function textToString(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return '';
  return String(value);
}

/**
 * Assemble the full CSV (header + rows) with CRLF terminators.
 * An empty row list still produces just the header so the file is not broken.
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

/** Download file name: safe prefix + local date YYYY-MM-DD. */
export function csvFileName(now: Date = new Date(), prefix = 'anggota-terpilih'): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${prefix}-${year}-${month}-${day}.csv`;
}

/**
 * Download the CSV as a Blob through a temporary anchor. The UTF-8 BOM is added
 * here (not in toCsv) so the pure helper stays free of invisible bytes.
 * An environment without URL.createObjectURL (e.g. jsdom) throws an Error
 * so the caller can show a failure message instead of silently succeeding.
 */
export function downloadCsv(csv: string, fileName: string): void {
  const createObjectUrl = typeof URL !== 'undefined' ? URL.createObjectURL : undefined;
  if (typeof createObjectUrl !== 'function') {
    throw new Error('URL.createObjectURL is not available in this environment.');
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
