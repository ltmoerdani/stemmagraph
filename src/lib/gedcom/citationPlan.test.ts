// Citation plan builder test (v155-i): buildCitationPlanFromRecords over
// raw GEDCStruct records produced by the vendor parser (GEDCStruct.fromString
// with the g7ConfGEDC dialect), the same pattern as famcStat.test.ts.
//
// Contract locked in: explicit eventKind per entry (BIRT vs DEAT on the same
// individual are distinguishable, MARR vs DIV on the same family are
// distinguishable), events without SOUR are skipped automatically
// (citationsOf returns empty), payloads
// sourcePointer/page/quay/note verbatim byte-identical, multi SOUR per event
// become multiple entries, empty input yields empty output, file order is
// preserved, memberId comes from the INDI record and relationId from the FAM
// record.
//
// Purity: no DB, no env, no network, never throws.
import { describe, it, expect } from 'vitest'
import { GEDCStruct, g7ConfGEDC } from './vendor/gedcstruct.js'
import { buildCitationPlanFromRecords } from './citationPlan'

/** Split GEDCOM text into top-level records. */
function parse(gedcom: string): GEDCStruct[] {
  return GEDCStruct.fromString(gedcom, g7ConfGEDC)
}

/** Split INDI and FAM records from one parse result. */
function split(records: GEDCStruct[]): {
  indi: GEDCStruct[]
  fam: GEDCStruct[]
} {
  return {
    indi: records.filter((r) => r.tag === 'INDI'),
    fam: records.filter((r) => r.tag === 'FAM'),
  }
}

/** Minimal GEDCOM 7 document with HEAD and TRLR. */
function doc(body: string[]): string {
  return ['0 HEAD', '1 GEDC', '2 VERS 7.0', ...body, '0 TRLR'].join('\n')
}

describe('buildCitationPlanFromRecords', () => {
  it('empty: empty input yields empty output', () => {
    expect(buildCitationPlanFromRecords([], [])).toEqual([])
  })

  it('a document without citations yields an empty plan', () => {
    const records = parse(
      doc([
        '0 @I1@ INDI',
        '1 BIRT',
        '2 DATE 1 JAN 1970',
        '0 @F1@ FAM',
        '1 MARR',
        '2 DATE 1975',
      ]),
    )
    const { indi, fam } = split(records)
    expect(buildCitationPlanFromRecords(indi, fam)).toEqual([])
  })

  it('BIRT vs DEAT are distinguishable on the same individual, memberId filled', () => {
    const records = parse(
      doc([
        '0 @I1@ INDI',
        '1 BIRT',
        '2 SOUR @S1@',
        '3 PAGE h. 12',
        '1 DEAT',
        '2 SOUR @S2@',
        '3 PAGE h. 40',
        '0 @S1@ SOUR',
        '0 @S2@ SOUR',
      ]),
    )
    const { indi, fam } = split(records)
    const plan = buildCitationPlanFromRecords(indi, fam)
    expect(plan).toHaveLength(2)
    expect(plan[0]).toMatchObject({
      memberId: 'I1',
      relationId: undefined,
      eventKind: 'BIRT',
      sourcePointer: '@S1@',
      page: 'h. 12',
    })
    expect(plan[1]).toMatchObject({
      memberId: 'I1',
      relationId: undefined,
      eventKind: 'DEAT',
      sourcePointer: '@S2@',
      page: 'h. 40',
    })
    expect(plan[0].page).not.toBe(plan[1].page)
  })

  it('MARR vs DIV are distinguishable on the same family, relationId filled', () => {
    const records = parse(
      doc([
        '0 @F1@ FAM',
        '1 MARR',
        '2 SOUR @S3@',
        '1 DIV',
        '2 SOUR @S4@',
        '0 @S3@ SOUR',
        '0 @S4@ SOUR',
      ]),
    )
    const { indi, fam } = split(records)
    const plan = buildCitationPlanFromRecords(indi, fam)
    expect(plan).toHaveLength(2)
    expect(plan[0]).toMatchObject({
      memberId: undefined,
      relationId: 'F1',
      eventKind: 'MARR',
      sourcePointer: '@S3@',
    })
    expect(plan[1]).toMatchObject({
      memberId: undefined,
      relationId: 'F1',
      eventKind: 'DIV',
      sourcePointer: '@S4@',
    })
  })

  it('events without SOUR are skipped: BIRT without SOUR between two cited events', () => {
    const records = parse(
      doc([
        '0 @I1@ INDI',
        '1 BIRT',
        '2 DATE 1 JAN 1970',
        '1 DEAT',
        '2 SOUR @S1@',
      ]),
    )
    const { indi, fam } = split(records)
    const plan = buildCitationPlanFromRecords(indi, fam)
    expect(plan).toHaveLength(1)
    expect(plan[0]).toMatchObject({ memberId: 'I1', eventKind: 'DEAT' })
  })

  it('page/quay/note verbatim byte-identical including space characters and capitalization', () => {
    const records = parse(
      doc([
        '0 @I1@ INDI',
        '1 BIRT',
        '2 SOUR @S9@',
        '3 PAGE  entri  ganda spasi  ',
        '3 QUAY 3',
        '3 NOTE Catatan: tetap apa adanya, tanpa ubah',
        '0 @S9@ SOUR',
      ]),
    )
    const { indi, fam } = split(records)
    const plan = buildCitationPlanFromRecords(indi, fam)
    expect(plan).toHaveLength(1)
    expect(plan[0].page).toBe('entri  ganda spasi  ')
    expect(plan[0].quay).toBe('3')
    expect(plan[0].note).toBe('Catatan: tetap apa adanya, tanpa ubah')
  })

  it('multiple SOUR per event become multiple entries, file order preserved', () => {
    const records = parse(
      doc([
        '0 @I1@ INDI',
        '1 BIRT',
        '2 SOUR @S1@',
        '3 PAGE pertama',
        '2 SOUR @S2@',
        '3 PAGE kedua',
        '2 SOUR @S3@',
        '0 @S1@ SOUR',
        '0 @S2@ SOUR',
        '0 @S3@ SOUR',
      ]),
    )
    const { indi, fam } = split(records)
    const plan = buildCitationPlanFromRecords(indi, fam)
    expect(plan.map((e) => e.sourcePointer)).toEqual(['@S1@', '@S2@', '@S3@'])
    expect(plan.map((e) => e.page)).toEqual(['pertama', 'kedua', undefined])
  })

  it('file order determinism: INDI before FAM, sub-record order preserved', () => {
    const records = parse(
      doc([
        '0 @I1@ INDI',
        '1 DEAT',
        '2 SOUR @S1@',
        '0 @I2@ INDI',
        '1 BIRT',
        '2 SOUR @S2@',
        '0 @F1@ FAM',
        '1 DIV',
        '2 SOUR @S3@',
        '0 @S1@ SOUR',
        '0 @S2@ SOUR',
        '0 @S3@ SOUR',
      ]),
    )
    const { indi, fam } = split(records)
    const plan = buildCitationPlanFromRecords(indi, fam)
    expect(
      plan.map((e) => [e.eventKind, e.sourcePointer].join(' ')),
    ).toEqual(['DEAT @S1@', 'BIRT @S2@', 'DIV @S3@'])
  })

  it('a pointer to an unregistered record becomes @VOID@ and is passed through as-is', () => {
    const records = parse(
      doc(['0 @I1@ INDI', '1 BIRT', '2 SOUR @NOPE@']),
    )
    const { indi, fam } = split(records)
    const plan = buildCitationPlanFromRecords(indi, fam)
    expect(plan).toHaveLength(1)
    expect(plan[0].sourcePointer).toBe('@VOID@')
  })

  it('a non-pointer payload on SOUR is passed through as-is', () => {
    const records = parse(
      doc(['0 @I1@ INDI', '1 BIRT', '2 SOUR bukan pointer']),
    )
    const { indi, fam } = split(records)
    const plan = buildCitationPlanFromRecords(indi, fam)
    expect(plan).toHaveLength(1)
    expect(plan[0].sourcePointer).toBe('bukan pointer')
  })

  it('non-INDI/non-FAM records are ignored, only relevant tags are scanned', () => {
    const records = parse(
      doc([
        '0 @S1@ SOUR',
        '1 TITL Akta',
        '0 @I1@ INDI',
        '1 BIRT',
        '2 SOUR @S1@',
      ]),
    )
    const indi = records.filter((r) => r.tag === 'INDI')
    const fam = records.filter((r) => r.tag === 'FAM')
    const plan = buildCitationPlanFromRecords(indi, fam)
    expect(plan).toHaveLength(1)
    expect(plan[0].memberId).toBe('I1')
  })

  it('INDI and FAM together: INDI first, then FAM', () => {
    const records = parse(
      doc([
        '0 @I1@ INDI',
        '1 BIRT',
        '2 SOUR @S1@',
        '0 @F1@ FAM',
        '1 MARR',
        '2 SOUR @S2@',
      ]),
    )
    const { indi, fam } = split(records)
    const plan = buildCitationPlanFromRecords(indi, fam)
    expect(plan.map((e) => e.eventKind)).toEqual(['BIRT', 'MARR'])
    expect(plan[0].memberId).toBe('I1')
    expect(plan[0].relationId).toBeUndefined()
    expect(plan[1].memberId).toBeUndefined()
    expect(plan[1].relationId).toBe('F1')
  })

  it('called twice with the same input yields identical results (determinism)', () => {
    const records = parse(
      doc([
        '0 @I1@ INDI',
        '1 BIRT',
        '2 SOUR @S1@',
        '1 DEAT',
        '2 SOUR @S2@',
        '0 @F1@ FAM',
        '1 MARR',
        '2 SOUR @S3@',
        '1 DIV',
        '2 SOUR @S4@',
      ]),
    )
    const { indi, fam } = split(records)
    const a = buildCitationPlanFromRecords(indi, fam)
    const b = buildCitationPlanFromRecords(indi, fam)
    expect(a).toEqual(b)
    expect(a).toHaveLength(4)
  })
})
