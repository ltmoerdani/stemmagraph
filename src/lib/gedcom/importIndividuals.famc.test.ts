// FAMC import capture unit test (STG v159-iii-a): famcStat on
// ImportedIndividual. One entry per pointer-bearing FAMC, fam = the target FAM
// record xref without @, STAT parsing via parseFamcStat, an INDI without FAMC has
// famcStat empty, byte-identical round trip through the vendor layer.

import { describe, expect, it } from 'vitest'
import { GEDCStruct, g7ConfGEDC } from './vendor/gedcstruct.js'
import { importIndividuals } from './importIndividuals'

/**
 * Helper: GEDCOM with INDI @I1@ holding free-form lines. Each xref in fams
 * produces a target FAM record with CHIL @I1@ so the FAMC pointer resolves.
 */
function indi(lines: string[], fams: string[] = ['F1']): string {
  return [
    '0 HEAD',
    '1 GEDC',
    '2 VERS 7.0',
    '0 @I1@ INDI',
    ...lines,
    ...fams.flatMap((f) => [`0 @${f}@ FAM`, '1 CHIL @I1@']),
    '0 TRLR',
    '',
  ].join('\n')
}

describe('importIndividuals - FAMC STAT enum valid', () => {
  it('STAT CHALLENGED is read into famcStat', () => {
    const out = importIndividuals(indi([
      '1 FAMC @F1@',
      '2 STAT CHALLENGED',
    ]))
    expect(out).toHaveLength(1)
    expect(out[0]!.famcStat).toHaveLength(1)
    expect(out[0]!.famcStat?.[0]?.fam).toBe('F1')
    expect(out[0]!.famcStat?.[0]?.stat.value).toBe('CHALLENGED')
    expect(out[0]!.famcStat?.[0]?.stat.warnings).toEqual([])
  })

  it('STAT DISPROVEN is read into famcStat', () => {
    const out = importIndividuals(indi([
      '1 FAMC @F2@',
      '2 STAT DISPROVEN',
    ], ['F2']))
    expect(out[0]!.famcStat?.[0]?.fam).toBe('F2')
    expect(out[0]!.famcStat?.[0]?.stat.value).toBe('DISPROVEN')
    expect(out[0]!.famcStat?.[0]?.stat.warnings).toEqual([])
  })

  it('STAT PROVEN is read into famcStat', () => {
    const out = importIndividuals(indi([
      '1 FAMC @F3@',
      '2 STAT PROVEN',
    ], ['F3']))
    expect(out[0]!.famcStat?.[0]?.fam).toBe('F3')
    expect(out[0]!.famcStat?.[0]?.stat.value).toBe('PROVEN')
    expect(out[0]!.famcStat?.[0]?.stat.warnings).toEqual([])
  })
})

describe('importIndividuals - invalid STAT', () => {
  it('unknown STAT: value empty, payload recorded verbatim in the warning', () => {
    const out = importIndividuals(indi([
      '1 FAMC @F1@',
      '2 STAT MAYBE',
    ]))
    expect(out[0]!.famcStat).toHaveLength(1)
    expect(out[0]!.famcStat?.[0]?.stat.value).toBeUndefined()
    expect(out[0]!.famcStat?.[0]?.stat.warnings).toHaveLength(1)
    expect(out[0]!.famcStat?.[0]?.stat.warnings[0]?.warning).toBe('invalid-stat')
    expect(out[0]!.famcStat?.[0]?.stat.warnings[0]?.raw).toBe('MAYBE')
  })

  it('STAT with free text: the raw warning copies the payload as-is', () => {
    const out = importIndividuals(indi([
      '1 FAMC @F1@',
      '2 STAT katanya sih iya',
    ]))
    expect(out[0]!.famcStat?.[0]?.stat.value).toBeUndefined()
    expect(out[0]!.famcStat?.[0]?.stat.warnings[0]?.raw).toBe('katanya sih iya')
  })
})

describe('importIndividuals - many FAMC and nil cases', () => {
  it('two FAMC on one INDI yield two entries in document order', () => {
    const out = importIndividuals(indi([
      '1 FAMC @F1@',
      '2 STAT PROVEN',
      '1 FAMC @F2@',
      '2 STAT CHALLENGED',
    ], ['F1', 'F2']))
    expect(out[0]!.famcStat).toHaveLength(2)
    expect(out[0]!.famcStat?.[0]?.fam).toBe('F1')
    expect(out[0]!.famcStat?.[0]?.stat.value).toBe('PROVEN')
    expect(out[0]!.famcStat?.[1]?.fam).toBe('F2')
    expect(out[0]!.famcStat?.[1]?.stat.value).toBe('CHALLENGED')
  })

  it('FAMC without STAT: the entry still exists, value nil without a warning', () => {
    const out = importIndividuals(indi(['1 FAMC @F1@']))
    expect(out[0]!.famcStat).toHaveLength(1)
    expect(out[0]!.famcStat?.[0]?.fam).toBe('F1')
    expect(out[0]!.famcStat?.[0]?.stat.value).toBeUndefined()
    expect(out[0]!.famcStat?.[0]?.stat.warnings).toEqual([])
  })

  it('INDI without FAMC: the famcStat property is absent (old shape preserved)', () => {
    const out = importIndividuals(indi(['1 NAME Budi /Santoso/'], []))
    expect(out[0]!.famcStat).toBeUndefined()
  })

  it('the FAMC pointer is recorded correctly without the @ signs', () => {
    const out = importIndividuals(indi([
      '1 FAMC @F12345@',
      '2 STAT DISPROVEN',
    ], ['F12345']))
    expect(out[0]!.famcStat?.[0]?.fam).toBe('F12345')
  })
})

describe('importIndividuals - round-trip and composition with existing data', () => {
  it('byte-identical round trip: FAMC with STAT intact through the vendor layer', () => {
    const src = indi([
      '1 NAME Anak /Kandung/',
      '1 SEX M',
      '1 FAMC @F1@',
      '2 STAT PROVEN',
    ])
    const records = GEDCStruct.fromString(src, g7ConfGEDC)
    expect(records.toString()).toBe(src)
  })

  it('existing output composition stays the same for INDI without FAMC', () => {
    const out = importIndividuals(indi([
      '1 NAME Budi /Santoso/',
      '1 SEX M',
      '1 BIRT',
      '2 DATE 12 JAN 1900',
      '2 PLAC Surabaya',
      '1 RESN PRIVACY',
    ], []))
    expect(out).toHaveLength(1)
    const p = out[0]!
    expect(p.xref).toBe('I1')
    expect(p.name).toBe('Budi /Santoso/')
    expect(p.sex).toBe('M')
    expect(p.birthDate?.dateKind).toBe('EXACT')
    expect(p.birthPlace).toBe('Surabaya')
    expect(p.deathDate).toBeUndefined()
    expect(p.deathPlace).toBeUndefined()
    expect(p.resn).toBe('PRIVACY')
    expect(p.noAssertions).toEqual([])
    expect(p.citations).toEqual([])
    expect(p.famcStat).toBeUndefined()
  })
})
