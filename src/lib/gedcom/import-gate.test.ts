import { describe, expect, it } from 'vitest';
import { runImportGate } from './import-gate';
import type { SchemaGateEntry } from './schema-gate';

const ROOT = '';
const INDI = 'https://gedcom.io/terms/v7/record-INDI';
const HEAD_URI = 'https://gedcom.io/terms/v7/HEAD';

function ent(
  line: number,
  superstructureUri: string,
  tag: string,
): SchemaGateEntry {
  return { line, superstructureUri, tag };
}

describe('import-gate', () => {
  it('empty input yields an empty report with no rejects', () => {
    const result = runImportGate([]);
    expect(result.report).toEqual({
      issues: [],
      extensionCount: 0,
      checkedCount: 0,
    });
    expect(result.rejects).toEqual([]);
  });

  it('legal structures pass without false rejects', () => {
    const result = runImportGate([
      ent(1, ROOT, 'HEAD'),
      ent(2, ROOT, 'INDI'),
      ent(3, INDI, 'NAME'),
      ent(5, INDI, 'NAME'),
    ]);
    expect(result.rejects).toEqual([]);
    expect(result.report.issues).toEqual([]);
    expect(result.report.checkedCount).toBe(4);
  });

  it('a single HEAD at root produces no rejects', () => {
    const result = runImportGate([ent(1, ROOT, 'HEAD')]);
    expect(result.rejects).toEqual([]);
    expect(result.report.checkedCount).toBe(1);
  });

  it('underscore tags are flagged as extensions, not rejected (GEDCOM 7 chapter 1.5)', () => {
    const result = runImportGate([ent(3, INDI, '_CUSTOM')]);
    expect(result.rejects).toEqual([]);
    expect(result.report.issues).toEqual([]);
    expect(result.report.extensionCount).toBe(1);
    expect(result.report.checkedCount).toBe(0);
  });

  it('extensions mixed with legal structures: no rejects, both counted', () => {
    const result = runImportGate([
      ent(1, ROOT, 'INDI'),
      ent(2, INDI, '_NOTE'),
      ent(3, INDI, 'NAME'),
    ]);
    expect(result.rejects).toEqual([]);
    expect(result.report.extensionCount).toBe(1);
    expect(result.report.checkedCount).toBe(2);
  });

  it('a misplaced structure produces a reject: line, parent URI, reason', () => {
    const result = runImportGate([ent(7, INDI, 'MARR')]);
    expect(result.rejects).toEqual([
      {
        line: 7,
        structureUri: INDI,
        reason: 'unknown_structure',
      },
    ]);
  });

  it('an unknown structure without an underscore is still rejected, not an extension', () => {
    const result = runImportGate([ent(4, ROOT, 'XXXX')]);
    expect(result.report.extensionCount).toBe(0);
    expect(result.rejects).toHaveLength(1);
    expect(result.rejects[0].reason).toBe('unknown_structure');
    expect(result.rejects[0].line).toBe(4);
  });

  it('cardinality {1:1} violated: rejected at second occurrence', () => {
    const result = runImportGate([ent(1, ROOT, 'HEAD'), ent(9, ROOT, 'HEAD')]);
    expect(result.rejects).toEqual([
      {
        line: 9,
        structureUri: HEAD_URI,
        reason: 'cardinality_violated',
      },
    ]);
    expect(result.report.checkedCount).toBe(1);
  });

  it('rejects map issues one-to-one in the same order', () => {
    const result = runImportGate([
      ent(2, INDI, 'MARR'),
      ent(3, ROOT, 'HEAD'),
      ent(4, ROOT, 'HEAD'),
    ]);
    expect(result.report.issues).toHaveLength(2);
    expect(result.rejects).toEqual([
      { line: 2, structureUri: INDI, reason: 'unknown_structure' },
      { line: 4, structureUri: HEAD_URI, reason: 'cardinality_violated' },
    ]);
  });

  it(' many unknown rejects: parse line order preserved', () => {
    const result = runImportGate([
      ent(5, INDI, 'MARR'),
      ent(6, INDI, 'DIV'),
      ent(8, INDI, 'MARR'),
    ]);
    expect(result.rejects.map((r) => r.line)).toEqual([5, 6, 8]);
    expect(result.rejects.every((r) => r.reason === 'unknown_structure')).toBe(
      true,
    );
  });

  it('the summary report is correct: combined checked, extension, issues', () => {
    const result = runImportGate([
      ent(1, ROOT, 'HEAD'),
      ent(2, ROOT, 'INDI'),
      ent(3, INDI, 'NAME'),
      ent(4, INDI, '_X'),
      ent(5, INDI, 'MARR'),
      ent(6, ROOT, 'HEAD'),
    ]);
    expect(result.report).toEqual({
      issues: [
        {
          line: 5,
          structureUri: INDI,
          tag: 'MARR',
          reason: 'unknown_structure',
        },
        {
          line: 6,
          structureUri: HEAD_URI,
          tag: 'HEAD',
          reason: 'cardinality_violated',
        },
      ],
      extensionCount: 1,
      checkedCount: 3,
    });
    expect(result.rejects).toHaveLength(2);
  });

  it('pure: the same input called twice produces an identical result', () => {
    const entries = [
      ent(1, ROOT, 'HEAD'),
      ent(2, INDI, 'NAME'),
      ent(3, ROOT, 'HEAD'),
    ];
    expect(runImportGate(entries)).toEqual(runImportGate(entries));
  });

  it('a reject carries no tag field (compact shape per contract)', () => {
    const result = runImportGate([ent(2, INDI, 'MARR')]);
    expect(Object.keys(result.rejects[0]).sort()).toEqual([
      'line',
      'reason',
      'structureUri',
    ]);
  });
});
