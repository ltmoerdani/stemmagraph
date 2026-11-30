// famcStat unit test (STG v125 phase i): 3 valid enums, invalid values ignored
// plus a warning, duplicate STAT keeps the first plus a warning, FAMC without
// STAT yields nothing, a full parse-serialize round trip, and an inline
// maximal70-style fixture (FAMC with STAT PROVEN).

import { describe, expect, it } from 'vitest'
import { GEDCStruct, g7ConfGEDC } from './vendor/gedcstruct.js'
import {
  parseFamcStat,
  serializeFamcStat,
  serializeFamcStatStruct,
  type FamcStatValue,
} from './famcStat'

/** Helper: parse GEDCOM text and take the first FAMC of the first INDI. */
function firstFamc(gedcom: string): GEDCStruct | undefined {
  const records = GEDCStruct.fromString(gedcom, g7ConfGEDC)
  const indi = records.find((r) => r.tag === 'INDI')
  return indi?.sub.find((s) => s.tag === 'FAMC')
}

/** Helper: a minimal FAMC struct without STAT, hung off an INDI-HEAD. */
function famcOnly(): GEDCStruct {
  const head = new GEDCStruct('HEAD', null)
  const indi = new GEDCStruct('INDI', head)
  return new GEDCStruct('FAMC', indi, '@F1@')
}

/** Helper: add a STAT with a string payload to a FAMC struct. */
function addStat(famc: GEDCStruct, payload: string): void {
  new GEDCStruct('STAT', famc, undefined, payload)
}

describe('parseFamcStat - enum valid', () => {
  it('terima CHALLENGED', () => {
    const famc = famcOnly()
    addStat(famc, 'CHALLENGED')
    const res = parseFamcStat(famc)
    expect(res.value).toBe('CHALLENGED')
    expect(res.warnings).toEqual([])
  })

  it('terima DISPROVEN', () => {
    const famc = famcOnly()
    addStat(famc, 'DISPROVEN')
    const res = parseFamcStat(famc)
    expect(res.value).toBe('DISPROVEN')
    expect(res.warnings).toEqual([])
  })

  it('terima PROVEN', () => {
    const famc = famcOnly()
    addStat(famc, 'PROVEN')
    const res = parseFamcStat(famc)
    expect(res.value).toBe('PROVEN')
    expect(res.warnings).toEqual([])
  })

  it('a payload with edge whitespace is accepted after trimming', () => {
    const famc = famcOnly()
    addStat(famc, '  PROVEN  ')
    const res = parseFamcStat(famc)
    expect(res.value).toBe('PROVEN')
    expect(res.warnings).toEqual([])
  })
})

describe('parseFamcStat - invalid values ignored', () => {
  it('values outside the enum are ignored: nil plus an invalid-stat warning', () => {
    const famc = famcOnly()
    addStat(famc, 'MAYBE')
    const res = parseFamcStat(famc)
    expect(res.value).toBeUndefined()
    expect(res.warnings).toHaveLength(1)
    expect(res.warnings[0]?.warning).toBe('invalid-stat')
    expect(res.warnings[0]?.raw).toBe('MAYBE')
  })

  it('enum-like values are never mapped to another relationship status', () => {
    const famc = famcOnly()
    addStat(famc, 'PROVENN')
    const res = parseFamcStat(famc)
    expect(res.value).toBeUndefined()
  })

  it('a non-string payload (undefined/null) is ignored as invalid', () => {
    const famc = famcOnly()
    const stat = new GEDCStruct('STAT', famc)
    expect(stat.payload == null).toBe(true)
    const res = parseFamcStat(famc)
    expect(res.value).toBeUndefined()
    expect(res.warnings[0]?.warning).toBe('invalid-stat')
  })

  it('an empty string is ignored as invalid', () => {
    const famc = famcOnly()
    addStat(famc, '')
    const res = parseFamcStat(famc)
    expect(res.value).toBeUndefined()
    expect(res.warnings[0]?.warning).toBe('invalid-stat')
  })

  it('lowercase values are not enum values (case-sensitive) and are ignored with a warning', () => {
    const famc = famcOnly()
    addStat(famc, 'proven')
    const res = parseFamcStat(famc)
    expect(res.value).toBeUndefined()
    expect(res.warnings[0]?.warning).toBe('invalid-stat')
  })
})

describe('parseFamcStat - multiple STAT', () => {
  it('uses the first valid STAT, records a duplicate warning for the second', () => {
    const famc = famcOnly()
    addStat(famc, 'PROVEN')
    addStat(famc, 'CHALLENGED')
    const res = parseFamcStat(famc)
    expect(res.value).toBe('PROVEN')
    expect(res.warnings).toHaveLength(1)
    expect(res.warnings[0]?.warning).toBe('duplicate-stat')
    expect(res.warnings[0]?.raw).toBe('CHALLENGED')
  })

  it('an invalid first STAT does not block the second valid STAT', () => {
    const famc = famcOnly()
    addStat(famc, 'MAYBE')
    addStat(famc, 'PROVEN')
    const res = parseFamcStat(famc)
    expect(res.value).toBe('PROVEN')
    expect(res.warnings).toHaveLength(1)
    expect(res.warnings[0]?.warning).toBe('invalid-stat')
  })
})

describe('parseFamcStat - no STAT and other structs', () => {
  it('FAMC without STAT returns nil without a warning', () => {
    const famc = famcOnly()
    const res = parseFamcStat(famc)
    expect(res.value).toBeUndefined()
    expect(res.warnings).toEqual([])
  })

  it('an undefined FAMC struct returns nil without a warning', () => {
    const res = parseFamcStat(undefined)
    expect(res.value).toBeUndefined()
    expect(res.warnings).toEqual([])
  })

  it('other sub-structures (NOTE) are ignored without a warning', () => {
    const famc = famcOnly()
    new GEDCStruct('NOTE', famc, undefined, 'catatan')
    const res = parseFamcStat(famc)
    expect(res.value).toBeUndefined()
    expect(res.warnings).toEqual([])
  })
})

describe('serializeFamcStat', () => {
  it('produces a STAT line for all three enum values', () => {
    expect(serializeFamcStat('CHALLENGED')).toBe('STAT CHALLENGED')
    expect(serializeFamcStat('DISPROVEN')).toBe('STAT DISPROVEN')
    expect(serializeFamcStat('PROVEN')).toBe('STAT PROVEN')
  })

  it('nil yields undefined so there is no STAT line', () => {
    expect(serializeFamcStat(undefined)).toBeUndefined()
  })

  it('values outside the enum are never serialized', () => {
    const liar = 'PROVENN' as unknown as FamcStatValue
    expect(serializeFamcStat(liar)).toBeUndefined()
  })

  it('serializeFamcStatStruct: a STAT struct with the correct payload', () => {
    const head = new GEDCStruct('HEAD', null)
    const indi = new GEDCStruct('INDI', head)
    const famc = new GEDCStruct('FAMC', indi, '@F1@')
    const stat = serializeFamcStatStruct('PROVEN', famc)
    expect(stat).toBeDefined()
    expect(stat?.tag).toBe('STAT')
    expect(stat?.payload).toBe('PROVEN')
  })

  it('serializeFamcStatStruct: nil yields undefined without a new struct', () => {
    const head = new GEDCStruct('HEAD', null)
    const indi = new GEDCStruct('INDI', head)
    const famc = new GEDCStruct('FAMC', indi, '@F1@')
    const before = famc.sub.length
    expect(serializeFamcStatStruct(undefined, famc)).toBeUndefined()
    expect(famc.sub.length).toBe(before)
  })
})

describe('parse-serialize round-trip pair', () => {
  it('full round trip: parse, serialize, parse again, value stable', () => {
    const src = [
      '0 HEAD',
      '1 GEDC',
      '2 VERS 7.0',
      '0 @I1@ INDI',
      '1 FAMC @F1@',
      '2 STAT PROVEN',
      '0 TRLR',
    ].join('\n')
    const famc = firstFamc(src)
    const first = parseFamcStat(famc)
    expect(first.value).toBe('PROVEN')
    const line = serializeFamcStat(first.value)
    expect(line).toBe('STAT PROVEN')
    const famc2 = firstFamc(
      [
        '0 HEAD',
        '1 GEDC',
        '2 VERS 7.0',
        '0 @I1@ INDI',
        '1 FAMC @F1@',
        `2 ${line!}`,
        '0 TRLR',
      ].join('\n'),
    )
    const second = parseFamcStat(famc2)
    expect(second.value).toBe(first.value)
    expect(second.warnings).toEqual([])
  })

  it('nil round trip: without STAT stays without STAT, output unchanged', () => {
    const src = [
      '0 HEAD',
      '1 GEDC',
      '2 VERS 7.0',
      '0 @I1@ INDI',
      '1 FAMC @F1@',
      '0 TRLR',
    ].join('\n')
    const famc = firstFamc(src)
    const res = parseFamcStat(famc)
    expect(res.value).toBeUndefined()
    expect(serializeFamcStat(res.value)).toBeUndefined()
    const statLines = src.split('\n').filter((l) => l.trim().endsWith('STAT')).length
    expect(statLines).toBe(0)
  })

  it('maximal70-style inline fixture: a FAMC with STAT PROVEN parses in full', () => {
    const src = [
      '0 HEAD',
      '1 GEDC',
      '2 VERS 7.0',
      '1 SOUR Stemmagraph',
      '0 @I1@ INDI',
      '1 NAME Anak /Kandung/',
      '1 SEX M',
      '1 FAMC @F1@',
      '2 STAT PROVEN',
      '0 @I2@ INDI',
      '1 NAME Ayah /Contoh/',
      '1 SEX M',
      '1 FAMS @F1@',
      '0 @F1@ FAM',
      '1 HUSB @I2@',
      '1 CHIL @I1@',
      '0 TRLR',
      '',
    ].join('\n')
    const records = GEDCStruct.fromString(src, g7ConfGEDC)
    const indi = records.find((r) => r.tag === 'INDI')
    const famc = indi?.sub.find((s) => s.tag === 'FAMC')
    const res = parseFamcStat(famc)
    expect(res.value).toBe('PROVEN')
    expect(res.warnings).toEqual([])
    expect(serializeFamcStat(res.value)).toBe('STAT PROVEN')
  })

  it('round-trip of all three enums through intact GEDCOM text', () => {
    const vals: FamcStatValue[] = ['CHALLENGED', 'DISPROVEN', 'PROVEN']
    for (const v of vals) {
      const famc = firstFamc(
        [
          '0 HEAD',
          '1 GEDC',
          '2 VERS 7.0',
          '0 @I1@ INDI',
          '1 FAMC @F1@',
          `2 STAT ${v}`,
          '0 TRLR',
        ].join('\n'),
      )
      const res = parseFamcStat(famc)
      expect(res.value).toBe(v)
      expect(serializeFamcStat(res.value)).toBe(`STAT ${v}`)
    }
  })
})
