/**
 * v397 XLSX Import Phase 1: test suite (AC5).
 * The .xlsx fixture is built deterministically via fflate zipSync, with no binary files
 * in the repo. Cases covered: date serial conversion (including the fictional
 * serial 60), the mini XML parser, the XLSX opener (sharedStrings,
 * inlineStr, numbers, multi-sheet, namespaces, no rels, not a zip),
 * and end-to-end previewXlsxImport (wrong header, invalid rows,
 * empty cells) identical to the v386 pipeline contract.
 */
import { describe, it, expect } from 'vitest';
import { excelSerialToIsoDate } from './date';
import { colRefToIndex, openXlsxFirstSheet, XlsxReadError } from './openXlsx';
import { decodeXmlEntities, localName, parseMiniXml } from './xml';
import { normalizeXlsxGrid, previewXlsxImport } from './previewXlsx';
import { buildXlsx, type FixtureCell } from './fixture';
import { zipSync, strToU8 } from 'fflate';

const HEADER: FixtureCell[] = [
  { ref: 'A1', value: 'name' },
  { ref: 'B1', value: 'nickname' },
  { ref: 'C1', value: 'marga' },
  { ref: 'D1', value: 'gender' },
  { ref: 'E1', value: 'birthDate' },
  { ref: 'F1', value: 'deathDate' },
  { ref: 'G1', value: 'birthPlace' },
  { ref: 'H1', value: 'isAlive' },
  { ref: 'I1', value: 'generation' },
  { ref: 'J1', value: 'maritalStatus' },
];

function row2(cells: FixtureCell[]): FixtureCell[] {
  return [...HEADER, ...cells];
}

describe('v397 excelSerialToIsoDate (AC2)', () => {
  it('serials 1 to 59 use the 1899-12-31 anchor', () => {
    expect(excelSerialToIsoDate(1)).toBe('1900-01-01');
    expect(excelSerialToIsoDate(59)).toBe('1900-02-28');
  });

  it('the fictional serial 60 (1900-02-29) is rejected with null', () => {
    expect(excelSerialToIsoDate(60)).toBeNull();
  });

  it('serials 61 and above use the 1899-12-30 anchor, skipping the fictional day', () => {
    expect(excelSerialToIsoDate(61)).toBe('1900-03-01');
    // serial 44197 is known as 2021-01-01 in modern Excel
    expect(excelSerialToIsoDate(44197)).toBe('2021-01-01');
  });

  it('invalid input: non-finite, zero, negative', () => {
    expect(excelSerialToIsoDate(0)).toBeNull();
    expect(excelSerialToIsoDate(-5)).toBeNull();
    expect(excelSerialToIsoDate(Number.NaN)).toBeNull();
    expect(excelSerialToIsoDate(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('time fractions are dropped via floor without changing the date', () => {
    expect(excelSerialToIsoDate(44197.5)).toBe('2021-01-01');
  });
});

describe('v397 parser XML mini (AC1)', () => {
  it('decodes named and numeric entities', () => {
    expect(decodeXmlEntities('A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&#65;')).toBe('A & B <C> "D" \'EA');
  });

  it('localName strips the namespace prefix', () => {
    expect(localName('x:worksheet')).toBe('worksheet');
    expect(localName('row')).toBe('row');
  });

  it('nested tags, symmetric self-closing tags, and skipped comments and declarations', () => {
    const seen: string[] = [];
    parseMiniXml(
      '<?xml version="1.0"?><!-- note --><root a="1" b=\'dua\'><leaf/><leaf>teks</leaf></root>',
      {
        onStartTag: (n) => seen.push(`open:${n}`),
        onEndTag: (n) => seen.push(`close:${n}`),
        onText: (t) => {
          if (t.trim() !== '') seen.push(`text:${t}`);
        },
      },
    );
    expect(seen).toEqual([
      'open:root',
      'open:leaf',
      'close:leaf',
      'open:leaf',
      'text:teks',
      'close:leaf',
      'close:root',
    ]);
  });

  it('truncated markup throws an honest error', () => {
    expect(() =>
      parseMiniXml('<a><b></a>', { onStartTag() {}, onEndTag() {}, onText() {} }),
    ).toThrow();
  });
});

describe('v397 colRefToIndex', () => {
  it('decodes Excel column letters', () => {
    expect(colRefToIndex('A')).toBe(0);
    expect(colRefToIndex('Z')).toBe(25);
    expect(colRefToIndex('AA')).toBe(26);
    expect(colRefToIndex('AJ')).toBe(35);
  });
});

describe('v397 openXlsxFirstSheet (AC1)', () => {
  it('sharedStrings, inlineStr, and numbers are read into a dense grid', () => {
    const cells = row2([
      { ref: 'A2', kind: 'shared', value: 'Andi' },
      { ref: 'D2', value: 'M' },
      { ref: 'E2', kind: 'number', value: '44197' },
      { ref: 'H2', value: 'true' },
    ]);
    const sheet = openXlsxFirstSheet(buildXlsx(cells, 2, { includeSharedStrings: true }));
    expect(sheet.name).toBe('Data');
    expect(sheet.rows[1][0]).toBe('Andi');
    expect(sheet.rows[1][3]).toBe('M');
    expect(sheet.rows[1][4]).toBe('44197');
    expect(sheet.rows[1][7]).toBe('true');
    // empty cells B2, C2, F2, G2, I2, J2 become empty strings, not undefined
    expect(sheet.rows[1][1]).toBe('');
    expect(sheet.rows[1][5]).toBe('');
  });

  it('inline string with decoded entities', () => {
    const cells = row2([{ ref: 'A2', kind: 'inline', value: 'Situmorang & Sons <Toba>' }]);
    const sheet = openXlsxFirstSheet(buildXlsx(cells, 2, { includeSharedStrings: false }));
    expect(sheet.rows[1][0]).toBe('Situmorang & Sons <Toba>');
  });

  it('multi-sheet: the first sheet is taken', () => {
    const cells = row2([{ ref: 'A2', value: 'X' }]);
    const sheet = openXlsxFirstSheet(buildXlsx(cells, 2, { extraSheets: ['Lain'] }));
    expect(sheet.name).toBe('Data');
  });

  it('tolerates the x: namespace prefix', () => {
    const cells = row2([{ ref: 'A2', kind: 'shared', value: 'Nala' }]);
    const sheet = openXlsxFirstSheet(
      buildXlsx(cells, 2, { namespaced: true, includeSharedStrings: true }),
    );
    expect(sheet.rows[1][0]).toBe('Nala');
  });

  it('a non-zip input throws XlsxReadError', () => {
    const bogus = new Uint8Array([1, 2, 3, 4, 5]);
    expect(() => openXlsxFirstSheet(bogus)).toThrow(XlsxReadError);
  });

  it('a zip without workbook.xml throws XlsxReadError', () => {
    const noWb = zipSync({ 'readme.txt': strToU8('not an xlsx') });
    expect(() => openXlsxFirstSheet(noWb)).toThrow(XlsxReadError);
  });
});

describe('v397 normalizeXlsxGrid (AC3)', () => {
  it('serials in the date columns are converted, the header stays literal', () => {
    const grid = [
      ['name', 'nickname', 'marga', 'gender', 'birthDate', 'deathDate', 'birthPlace', 'isAlive', 'generation', 'maritalStatus'],
      ['Budi', '', '', 'M', '44197', '', '', 'true', '', ''],
      ['Sari', '', '', 'F', '1900-02-29', '', '', 'true', '', ''],
    ];
    const out = normalizeXlsxGrid({ name: 'Data', rows: grid });
    expect(out[0][4]).toBe('birthDate');
    expect(out[1][4]).toBe('2021-01-01');
    // fake serial 60: the original string is forwarded and later rejected by v386 validation
    expect(out[2][4]).toBe('1900-02-29');
  });

  it('a non-serial date string is forwarded as-is', () => {
    const out = normalizeXlsxGrid({
      name: 'Data',
      rows: [
        ['name', 'nickname', 'marga', 'gender', 'birthDate', 'deathDate', 'birthPlace', 'isAlive', 'generation', 'maritalStatus'],
        ['Budi', '', '', 'M', '1980-05-12', '', '', 'true', '', ''],
      ],
    });
    expect(out[1][4]).toBe('1980-05-12');
  });
});

describe('v397 previewXlsxImport end-to-end (AC3/AC5)', () => {
  it('a valid row becomes a complete CsvMemberDraft with the date serial', () => {
    const cells = row2([
      { ref: 'A2', kind: 'shared', value: 'Andi Situmorang' },
      { ref: 'D2', value: 'M' },
      { ref: 'E2', kind: 'number', value: '44197' },
      { ref: 'H2', value: 'true' },
    ]);
    const preview = previewXlsxImport(buildXlsx(cells, 2, { includeSharedStrings: true }));
    expect(preview.valid).toHaveLength(1);
    expect(preview.valid[0].name).toBe('Andi Situmorang');
    expect(preview.valid[0].birthDate).toBe('2021-01-01');
    expect(preview.invalid).toHaveLength(0);
  });

  it('a wrong header is rejected entirely per the v386 contract', () => {
    const cells: FixtureCell[] = [
      { ref: 'A1', value: 'nama' },
      { ref: 'A2', value: 'Andi' },
    ];
    const preview = previewXlsxImport(buildXlsx(cells, 2, {}));
    expect(preview.valid).toHaveLength(0);
    expect(preview.invalid.length).toBeGreaterThan(0);
  });

  it('an invalid row (unknown gender) enters the rejection list with its row number', () => {
    const cells = row2([
      { ref: 'A2', value: 'Budi' },
      { ref: 'D2', value: 'Z' },
      { ref: 'E2', value: '1980-05-12' },
      { ref: 'H2', value: 'true' },
    ]);
    const preview = previewXlsxImport(buildXlsx(cells, 2, {}));
    expect(preview.valid).toHaveLength(0);
    // v386 contract: row numbers count data rows, the first data row = 1
    expect(preview.invalid[0].row).toBe(1);
  });

  it('an empty date cell is accepted as optional per v386', () => {
    const cells = row2([
      { ref: 'A2', value: 'Citra' },
      { ref: 'D2', value: 'F' },
      { ref: 'H2', value: 'true' },
    ]);
    const preview = previewXlsxImport(buildXlsx(cells, 2, {}));
    expect(preview.valid).toHaveLength(1);
    expect(preview.valid[0].birthDate).toBe('');
  });
});
