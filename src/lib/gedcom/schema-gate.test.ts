import { describe, expect, it } from 'vitest';
import { runSchemaGate, type SchemaGateEntry } from './schema-gate';

const ROOT = '';
const INDI = 'https://gedcom.io/terms/v7/record-INDI';
const HEAD_URI = 'https://gedcom.io/terms/v7/HEAD';
const SEX_URI = 'https://gedcom.io/terms/v7/SEX';

function ent(line: number, superstructureUri: string, tag: string): SchemaGateEntry {
  return { line, superstructureUri, tag };
}

describe('schema-gate', () => {
  it('runSchemaGate([]) returns an empty report', () => {
    expect(runSchemaGate([])).toEqual({
      issues: [],
      extensionCount: 0,
      checkedCount: 0,
    });
  });

  it('a legal INDI NAME structure raises checkedCount without issues', () => {
    const report = runSchemaGate([ent(1, INDI, 'NAME'), ent(4, INDI, 'NAME')]);
    expect(report.issues).toEqual([]);
    expect(report.checkedCount).toBe(2);
  });

  it('an unknown structure produces an unknown_structure issue with the parent URI', () => {
    const report = runSchemaGate([ent(7, INDI, 'MARR')]);
    expect(report.issues).toHaveLength(1);
    expect(report.issues[0]).toEqual({
      line: 7,
      structureUri: INDI,
      tag: 'MARR',
      reason: 'unknown_structure',
    });
    expect(report.checkedCount).toBe(0);
  });

  it('cardinality {1:1} violated: issue at second occurrence', () => {
    const report = runSchemaGate([ent(1, ROOT, 'HEAD'), ent(2, ROOT, 'HEAD')]);
    expect(report.issues).toHaveLength(1);
    expect(report.issues[0]).toEqual({
      line: 2,
      structureUri: HEAD_URI,
      tag: 'HEAD',
      reason: 'cardinality_violated',
    });
    expect(report.checkedCount).toBe(1);
  });

  it('cardinality {1:1} satisfied: one HEAD at the root, no issues', () => {
    const report = runSchemaGate([ent(1, ROOT, 'HEAD')]);
    expect(report.issues).toEqual([]);
    expect(report.checkedCount).toBe(1);
    expect(report.extensionCount).toBe(0);
  });

  it('an underscore tag counts as an extension without issues', () => {
    const report = runSchemaGate([ent(3, INDI, '_EXT')]);
    expect(report.issues).toEqual([]);
    expect(report.extensionCount).toBe(1);
    expect(report.checkedCount).toBe(0);
  });

  it('the issue line points at the occurrence that exceeds the limit', () => {
    const report = runSchemaGate([
      ent(4, INDI, 'SEX'),
      ent(8, INDI, 'SEX'),
      ent(15, INDI, 'SEX'),
    ]);
    expect(report.issues).toHaveLength(1);
    expect(report.issues[0]?.line).toBe(8);
    expect(report.issues[0]?.reason).toBe('cardinality_violated');
    expect(report.issues[0]?.structureUri).toBe(SEX_URI);
  });

  it('an empty superstructure means the document root for HEAD {1:1}', () => {
    const rootDokumen = runSchemaGate([ent(1, ROOT, 'HEAD')]);
    expect(rootDokumen.issues).toEqual([]);
    expect(rootDokumen.checkedCount).toBe(1);

    // HEAD under another parent is not in the known table.
    const salahInduk = runSchemaGate([ent(9, INDI, 'HEAD')]);
    expect(salahInduk.issues).toHaveLength(1);
    expect(salahInduk.issues[0]?.reason).toBe('unknown_structure');
    expect(salahInduk.issues[0]?.structureUri).toBe(INDI);
  });
});
