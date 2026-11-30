// Characterization tests for event-level GEDCOM 7 citation capture (v151-i/ii).
//
// Contract documented AS-IS since v151-ii (commit d2c632c):
// the importIndividuals/importFamilies import path stores SOUR citations
// event-level in citations[] (ParsedCitation from citation.ts). The payload
// is passed through verbatim without normalization, the same discipline as RESN
// and noAssertions:
//   - sourcePointer: '@<xref>@' for a registered pointer, '@VOID@' for
//     a pointer to an unregistered record (the vendor nulls the payload in
//     fixPtrs), a non-pointer payload is passed through as-is.
//   - page/quay/note: the payload string of the PAGE/QUAY/NOTE substructure under
//     SOUR each, verbatim; undefined when absent. A NOTE hung
//     directly under the event (not under SOUR) is not
//     included in citations.
//   - File order is preserved per event, and the wiring combines BIRT
//     then DEAT (MARR then DIV) on one record.
//   - A SOUR without sub-structures still makes the list, pointer only.
//
// Test pattern: text parser straight to the pure functions, inline GEDCOM 7
// string fixtures. Purity: no DB, no env, no network, never throws.
import { describe, it, expect } from 'vitest'
import { importIndividuals } from './importIndividuals'
import { importFamilies } from './importFamilies'

function ged(lines: string[]): string {
  return ['0 HEAD', '1 GEDC', '2 VERS 7.0', ...lines, '0 TRLR'].join('\n')
}

/** Key set of the INDI import result as-is since v151-ii: citations included. */
const INDI_KEYS = [
  'birthDate',
  'birthPlace',
  'citations',
  'deathDate',
  'deathPlace',
  'name',
  'noAssertions',
  'resn',
  'sex',
  'xref',
]

/** Key set of the FAM import result as-is since v151-ii: citations included. */
const FAM_KEYS = [
  'childLinks',
  'children',
  'citations',
  'divorceDate',
  'husband',
  'marriageDate',
  'marriagePlace',
  'noAssertions',
  'resn',
  'wife',
  'xref',
]

describe('source citation capture (v151-i)', () => {
  it('2 SOUR under 1 BIRT are stored verbatim in citations: PAGE and QUAY included', () => {
    const indis = importIndividuals(
      ged([
        '0 @I1@ INDI',
        '1 NAME Budi',
        '1 BIRT',
        '2 DATE 12 JAN 1900',
        '2 PLAC Surabaya',
        '2 SOUR @S1@',
        '3 PAGE halaman 12',
        '3 QUAY 3',
        '2 SOUR @S2@',
        '3 PAGE entri atas',
        '3 QUAY 1',
        '0 @S1@ SOUR',
        '1 TITL Akta kelahiran 1900',
        '0 @S2@ SOUR',
        '1 TITL Register gereja',
      ]),
    )
    expect(indis).toHaveLength(1)
    expect(indis[0].name).toBe('Budi')
    expect(indis[0].birthDate).toEqual({
      dateKind: 'EXACT',
      year: 1900,
      month: 1,
      day: 12,
      originalDateString: '12 JAN 1900',
    })
    expect(indis[0].birthPlace).toBe('Surabaya')
    expect(indis[0].citations).toEqual([
      { sourcePointer: '@S1@', page: 'halaman 12', quay: '3' },
      { sourcePointer: '@S2@', page: 'entri atas', quay: '1' },
    ])
    expect(Object.keys(indis[0]).sort()).toEqual(INDI_KEYS)
  })

  it('a NOTE under SOUR DEAT enters citations.note verbatim; an event-level NOTE is not included', () => {
    const indis = importIndividuals(
      ged([
        '0 @I1@ INDI',
        '1 DEAT',
        '2 DATE 2 FEB 1950',
        '2 PLAC Jakarta',
        '2 SOUR @S1@',
        '3 NOTE dimakamkan di tanah keluarga',
        '2 NOTE catatan langsung di event kematian',
        '0 @S1@ SOUR',
        '1 TITL Surat kematian',
      ]),
    )
    expect(indis).toHaveLength(1)
    expect(indis[0].deathDate).toMatchObject({
      year: 1950,
      originalDateString: '2 FEB 1950',
    })
    expect(indis[0].deathPlace).toBe('Jakarta')
    // NOTE under SOUR is stored verbatim; the full toEqual locks that
    // A NOTE hung directly under DEAT does not leak into the list.
    expect(indis[0].citations).toEqual([
      {
        sourcePointer: '@S1@',
        note: 'dimakamkan di tanah keluarga',
      },
    ])
    // An event-level NOTE is not NO: the no-assertion path does not touch it.
    expect(indis[0].noAssertions).toEqual([])
  })

  it('FAM-level MARR: a SOUR with PAGE, QUAY, and NOTE is captured in family.citations', () => {
    const fams = importFamilies(
      ged([
        '0 @F1@ FAM',
        '1 HUSB @I1@',
        '1 WIFE @I2@',
        '1 MARR',
        '2 DATE 20 JUN 1925',
        '2 PLAC Bandung',
        '2 SOUR @S1@',
        '3 PAGE nomor 44',
        '3 QUAY 2',
        '3 NOTE tercatat di buku gereja',
        '0 @I1@ INDI',
        '0 @I2@ INDI',
        '0 @S1@ SOUR',
      ]),
    )
    expect(fams).toHaveLength(1)
    expect(fams[0].husband).toBe('I1')
    expect(fams[0].wife).toBe('I2')
    expect(fams[0].marriageDate).toMatchObject({
      year: 1925,
      originalDateString: '20 JUN 1925',
    })
    expect(fams[0].marriagePlace).toBe('Bandung')
    expect(fams[0].noAssertions).toEqual([])
    expect(fams[0].citations).toEqual([
      {
        sourcePointer: '@S1@',
        page: 'nomor 44',
        quay: '2',
        note: 'tercatat di buku gereja',
      },
    ])
    expect(Object.keys(fams[0]).sort()).toEqual(FAM_KEYS)
  })

  it('a non-standard QUAY is passed through as-is without normalization', () => {
    const indis = importIndividuals(
      ged([
        '0 @I1@ INDI',
        '1 BIRT',
        '2 SOUR @S1@',
        '3 QUAY tinggi sekali',
        '0 @S1@ SOUR',
      ]),
    )
    expect(indis).toHaveLength(1)
    expect(indis[0].citations).toEqual([
      { sourcePointer: '@S1@', quay: 'tinggi sekali' },
    ])
  })

  it('one individual with BIRT and DEAT multi-SOUR: file order preserved, BIRT first then DEAT', () => {
    const indis = importIndividuals(
      ged([
        '0 @I1@ INDI',
        '1 BIRT',
        '2 SOUR @S1@',
        '2 SOUR @S2@',
        '1 DEAT',
        '2 SOUR @S3@',
        '0 @S1@ SOUR',
        '0 @S2@ SOUR',
        '0 @S3@ SOUR',
      ]),
    )
    expect(indis).toHaveLength(1)
    expect(indis[0].citations).toEqual([
      { sourcePointer: '@S1@' },
      { sourcePointer: '@S2@' },
      { sourcePointer: '@S3@' },
    ])
  })

  it('a SOUR without sub-structures still makes the list with the pointer only', () => {
    const indis = importIndividuals(
      ged([
        '0 @I1@ INDI',
        '1 BIRT',
        '2 DATE 3 MAR 1901',
        '2 SOUR @S1@',
        '0 @S1@ SOUR',
        '1 TITL Arsip paroki',
      ]),
    )
    expect(indis).toHaveLength(1)
    expect(indis[0].citations).toEqual([{ sourcePointer: '@S1@' }])
  })

  it('a pointer to an unregistered record yields @VOID@', () => {
    const indis = importIndividuals(
      ged([
        '0 @I1@ INDI',
        '1 DEAT',
        '2 SOUR @S9@',
        '3 PAGE halaman hantu',
      ]),
    )
    expect(indis).toHaveLength(1)
    // The vendor nulls a pointer payload that fails to resolve; the helper
    // citation maps it to '@VOID@'. Sub-structures still follow verbatim.
    expect(indis[0].citations).toEqual([
      { sourcePointer: '@VOID@', page: 'halaman hantu' },
    ])
  })

  it('MARR and DIV on one FAM: different SOUR per event, MARR first then DIV', () => {
    const fams = importFamilies(
      ged([
        '0 @F1@ FAM',
        '1 HUSB @I1@',
        '1 WIFE @I2@',
        '1 MARR',
        '2 DATE 20 JUN 1925',
        '2 SOUR @S1@',
        '3 PAGE hlm 7',
        '1 DIV',
        '2 DATE 5 OCT 1940',
        '2 SOUR @S2@',
        '3 QUAY 0',
        '0 @I1@ INDI',
        '0 @I2@ INDI',
        '0 @S1@ SOUR',
        '0 @S2@ SOUR',
      ]),
    )
    expect(fams).toHaveLength(1)
    expect(fams[0].marriageDate).toMatchObject({ year: 1925 })
    expect(fams[0].divorceDate).toMatchObject({ year: 1940 })
    expect(fams[0].citations).toEqual([
      { sourcePointer: '@S1@', page: 'hlm 7' },
      { sourcePointer: '@S2@', quay: '0' },
    ])
  })

  it('negative case: an event without SOUR yields empty citations and serialized output with no citation tokens', () => {
    const indis = importIndividuals(
      ged([
        '0 @I1@ INDI',
        '1 NAME Siti',
        '1 BIRT',
        '2 DATE 1 APR 1930',
        '2 PLAC Semarang',
        '1 DEAT',
        '2 DATE 6 MAY 2000',
      ]),
    )
    expect(indis).toHaveLength(1)
    expect(indis[0].birthDate).toMatchObject({ year: 1930 })
    expect(indis[0].deathDate).toMatchObject({ year: 2000 })
    expect(indis[0].citations).toEqual([])
    expect(Object.keys(indis[0]).sort()).toEqual(INDI_KEYS)
    const serialized = JSON.stringify(indis[0])
    for (const token of ['SOUR', 'PAGE', 'QUAY', 'S1']) {
      expect(serialized).not.toContain(token)
    }
  })
})
