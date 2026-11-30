// PEDI and ADOP-FAMC wiring test on importFamilies (STG v159 phase iii-b,
// GOAL v159-STG-T0D-RELATIONSHIPS-RT-GAP): capture the PEDI substructure under each
// CHIL plus the ADOP enum under the ADOP.FAMC event when present, resolve via
// resolvePedi/resolveAdop, unknown values become a verbatim phrase (webtrees pattern),
// duplicate CHIL pointers must not crash, round-trip byte-identical with the vendor.

import { describe, expect, it } from 'vitest'
import { GEDCStruct, g7ConfGEDC } from './vendor/gedcstruct.js'
import { importFamilies } from './importFamilies'

/**
 * Helper: GEDCOM with one FAM @F1@ and free-form lines. INDI records I1..I4
 * are provided so every CHIL/HUSB/WIFE pointer resolves in the vendor layer
 * (unresolved pointers are dropped by the vendor, not fabricated).
 */
function fam(lines: string[]): string {
  return [
    '0 HEAD',
    '1 GEDC',
    '2 VERS 7.0',
    '0 @I1@ INDI',
    '0 @I2@ INDI',
    '0 @I3@ INDI',
    '0 @I4@ INDI',
    '0 @F1@ FAM',
    '1 HUSB @I1@',
    '1 WIFE @I2@',
    ...lines,
    '0 TRLR',
    '',
  ].join('\n')
}

describe('importFamilies - PEDI and ADOP-FAMC (v159 iii-b)', () => {
  it('(a) FAM without PEDI: childLinks has no entries, no error', () => {
    const out = importFamilies(fam(['1 CHIL @I3@']))
    expect(out).toHaveLength(1)
    expect(out[0]!.children).toEqual(['I3'])
    expect(out[0]!.childLinks).toEqual([])
  })

  it('(b) CHIL PEDI BIRTH: known true, value terisi', () => {
    const out = importFamilies(fam(['1 CHIL @I3@', '2 PEDI BIRTH']))
    expect(out[0]!.childLinks).toHaveLength(1)
    expect(out[0]!.childLinks?.[0]?.fam).toBe('F1')
    expect(out[0]!.childLinks?.[0]?.pedi).toEqual({
      value: 'BIRTH',
      phrase: null,
      raw: 'BIRTH',
      known: true,
    })
  })

  it('(c) CHIL PEDI ADOPTED: known true', () => {
    const out = importFamilies(fam(['1 CHIL @I3@', '2 PEDI ADOPTED']))
    expect(out[0]!.childLinks?.[0]?.pedi).toEqual({
      value: 'ADOPTED',
      phrase: null,
      raw: 'ADOPTED',
      known: true,
    })
  })

  it('(d) PEDI OTHER with PHRASE: the phrase is stored verbatim', () => {
    const out = importFamilies(fam([
      '1 CHIL @I3@',
      '2 PEDI OTHER',
      '3 PHRASE anak diangkat menurut adat',
    ]))
    expect(out[0]!.childLinks?.[0]?.pedi).toEqual({
      value: 'OTHER',
      phrase: 'anak diangkat menurut adat',
      raw: 'OTHER',
      known: true,
    })
  })

  it('(e) PEDI RADA unknown value: known false, raw phrase intact', () => {
    const out = importFamilies(fam(['1 CHIL @I3@', '2 PEDI RADA']))
    expect(out[0]!.childLinks?.[0]?.pedi).toEqual({
      value: null,
      phrase: 'RADA',
      raw: 'RADA',
      known: false,
    })
  })

  it('(f) SEALING without an ADOP event: still valid, no error', () => {
    const out = importFamilies(fam(['1 CHIL @I3@', '2 PEDI SEALING']))
    expect(out[0]!.childLinks?.[0]?.pedi?.value).toBe('SEALING')
    expect(out[0]!.childLinks?.[0]?.pedi?.known).toBe(true)
    expect(out[0]!.childLinks?.[0]?.adop).toBeUndefined()
  })

  it('(g) two CHIL with different PEDI in one FAM: entries in file order', () => {
    const out = importFamilies(fam([
      '1 CHIL @I3@',
      '2 PEDI BIRTH',
      '1 CHIL @I4@',
      '2 PEDI FOSTER',
    ]))
    expect(out[0]!.children).toEqual(['I3', 'I4'])
    expect(out[0]!.childLinks).toHaveLength(2)
    expect(out[0]!.childLinks?.[0]?.pedi?.value).toBe('BIRTH')
    expect(out[0]!.childLinks?.[1]?.pedi?.value).toBe('FOSTER')
  })

  it('(h) duplicate CHIL pointer: no crash, one entry per occurrence', () => {
    const out = importFamilies(fam([
      '1 CHIL @I3@',
      '2 PEDI BIRTH',
      '1 CHIL @I3@',
      '2 PEDI ADOPTED',
    ]))
    expect(out[0]!.children).toEqual(['I3', 'I3'])
    expect(out[0]!.childLinks).toHaveLength(2)
    expect(out[0]!.childLinks?.[0]?.pedi?.value).toBe('BIRTH')
    expect(out[0]!.childLinks?.[1]?.pedi?.value).toBe('ADOPTED')
  })

  it('(i) FAM without CHIL: children empty, childLinks has no entries', () => {
    const out = importFamilies(fam([]))
    expect(out[0]!.children).toEqual([])
    expect(out[0]!.childLinks).toEqual([])
  })

  it('(j) round-trip: fromString then toString keeps PEDI byte-identical', () => {
    // Vendor mechanics note: a record xref is only printed again when that
    // record is the target of at least one pointer (#ref). That is why this
    // fixture deliberately makes every INDI and FAM targeted (helper iii-a pattern).
    const plain = [
      '0 HEAD',
      '1 GEDC',
      '2 VERS 7.0',
      '0 @I1@ INDI',
      '0 @I2@ INDI',
      '0 @I3@ INDI',
      '1 FAMC @F1@',
      '0 @I4@ INDI',
      '0 @F1@ FAM',
      '1 HUSB @I1@',
      '1 WIFE @I2@',
      '1 CHIL @I3@',
      '2 PEDI ADOPTED',
      '1 CHIL @I4@',
      '2 PEDI BIRTH',
      '0 TRLR',
      '',
    ].join('\n')
    expect(GEDCStruct.fromString(plain, g7ConfGEDC).toString()).toBe(plain)
    const lengkap = [
      '0 HEAD',
      '1 GEDC',
      '2 VERS 7.0',
      '0 @I1@ INDI',
      '0 @I2@ INDI',
      '0 @I3@ INDI',
      '1 FAMC @F1@',
      '0 @I4@ INDI',
      '0 @F1@ FAM',
      '1 HUSB @I1@',
      '1 WIFE @I2@',
      '1 CHIL @I3@',
      '2 PEDI OTHER',
      '3 PHRASE anak diangkat menurut adat',
      '2 ADOP',
      '3 FAMC @F1@',
      '4 ADOP BOTH',
      '1 CHIL @I4@',
      '2 PEDI SEALING',
      '0 TRLR',
      '',
    ].join('\n')
    expect(GEDCStruct.fromString(lengkap, g7ConfGEDC).toString()).toBe(lengkap)
  })

  it('(k) ADOP event with FAMC ADOP HUSB: adop known true', () => {
    const out = importFamilies(fam([
      '1 CHIL @I3@',
      '2 PEDI ADOPTED',
      '2 ADOP',
      '3 FAMC @F1@',
      '4 ADOP HUSB',
    ]))
    expect(out[0]!.childLinks?.[0]?.adop).toEqual({
      value: 'HUSB',
      phrase: null,
      raw: 'HUSB',
      known: true,
    })
  })

  it('(l) ADOP unknown value: known false, raw phrase intact', () => {
    const out = importFamilies(fam([
      '1 CHIL @I3@',
      '2 ADOP',
      '3 FAMC @F1@',
      '4 ADOP KEDUANYA',
    ]))
    expect(out[0]!.childLinks?.[0]?.pedi).toBeUndefined()
    expect(out[0]!.childLinks?.[0]?.adop).toEqual({
      value: null,
      phrase: 'KEDUANYA',
      raw: 'KEDUANYA',
      known: false,
    })
  })
})
