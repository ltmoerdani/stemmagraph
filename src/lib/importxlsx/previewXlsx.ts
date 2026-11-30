/**
 * v397 XLSX Import Phase 1: bridge from the XLSX grid to the v386 preview pipeline (AC3).
 *
 * The contract is not loosened: the first-row header must be identical
 * to CSV_TEMPLATE_HEADER (10 columns, same order). Every date cell
 * from an Excel serial is converted by excelSerialToIsoDate; string
 * cells still go through the v386 ISO validation. The grid is normalized into
 * CSV-equivalent row arrays and then forwarded to previewCsvImport
 * so that valid drafts, invalid rows, row numbers, and reasons are
 * identical to CSV import. No silent data loss.
 */
import { previewCsvImport, type CsvImportPreview } from '../importcsv/validateCsv';
import { excelSerialToIsoDate } from './date';
import { openXlsxFirstSheet, type XlsxSheet } from './openXlsx';

/** Indices of the two date columns in the fixed 10-column template. */
const DATE_COLUMN_INDICES = [4, 5] as const;

/** Serial numbers below 1 are dates only when the cell is numeric-looking. */
function isNumericLike(text: string): boolean {
  return /^-?\d+(\.\d+)?$/.test(text.trim());
}

/** Converts serial-looking date cells to ISO so the v386 validator accepts them. */
export function normalizeXlsxGrid(sheet: XlsxSheet): string[][] {
  return sheet.rows.map((row, rowIdx) =>
    row.map((cell, colIdx) => {
      const text = cell.trim();
      if (rowIdx === 0) return text; // header row stays literal
      if (!DATE_COLUMN_INDICES.includes(colIdx as 4 | 5)) return text;
      if (text === '') return text;
      if (!isNumericLike(text)) return text; // string dates: validated by v386
      const serial = Number.parseFloat(text);
      const iso = excelSerialToIsoDate(serial);
      return iso ?? text; // invalid serial falls through to v386 honest rejection
    }),
  );
}

/** Builds the CSV-equivalent payload and previews it via the v386 pipeline. */
export function previewXlsxImport(buffer: Uint8Array): CsvImportPreview {
  const sheet = openXlsxFirstSheet(buffer);
  const grid = normalizeXlsxGrid(sheet);
  const csvLike = grid
    .map((row) => row.map((cell) => (cell.includes('"') || cell.includes(',') ? `"${cell.replace(/"/g, '""')}"` : cell)).join(','))
    .join('\n');
  return previewCsvImport(csvLike);
}
