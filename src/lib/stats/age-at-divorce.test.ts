/**
 * Dedicated test v355: computeAgeAtDivorceDistributions
 * (src/lib/stats/age-at-divorce.ts). Test-only, pure: no DB,
 * no network, no system clock so it is fully deterministic.
 * Cases follow contract v355: happy path two series, overflow 80+,
 * co-trim leading/trailing/both sides, interior zeros preserved, a single
 * zero side, the parser throwing a prefixed error, invalid dates per record,
 * leap day, negative age, other sex, empty input, order determinism,
 * ascending key order, exclusion counters.
 */

import { describe, expect, it } from 'vitest'
import {
  AGE_AT_DIVORCE_BUCKET_KEYS,
  computeAgeAtDivorceDistributions,
  type AgeAtDivorceEntry,
} from './age-at-divorce'

function m(birthDate: string | null, divorceDate: string | null): AgeAtDivorceEntry {
  return { sex: 'M', birthDate, divorceDate }
}

function f(birthDate: string | null, divorceDate: string | null): AgeAtDivorceEntry {
  return { sex: 'F', birthDate, divorceDate }
}

describe('computeAgeAtDivorceDistributions', () => {
  it('case 1: happy path both series values correct and keys identical', () => {
    const result = computeAgeAtDivorceDistributions([
      m('1960-05-10', '1990-06-01'), // usia 30 band 30-34
      m('1970-03-15', '2000-03-14'), // age 29 band 25-29 (anniversary not yet passed)
      f('1980-07-20', '2010-07-20'), // usia 30 band 30-34
      f('1950-01-01', '2015-08-09'), // usia 65 band 65-69
    ])
    expect(Object.keys(result.husband)).toEqual(Object.keys(result.wife))
    expect(result.husband['25-29']).toBe(1)
    expect(result.husband['30-34']).toBe(1)
    expect(result.wife['30-34']).toBe(1)
    expect(result.wife['65-69']).toBe(1)
    expect(result.excludedInvalid).toBe(0)
    expect(result.excludedNegative).toBe(0)
    expect(result.excludedOtherSex).toBe(0)
  })

  it('case 2: ages 93 and 80 land in the 80+ overflow band', () => {
    const result = computeAgeAtDivorceDistributions([
      m('1930-02-01', '2023-03-01'), // usia 93
      f('1943-06-30', '2023-06-30'), // age 80 (anniversary exactly passed)
      m('1944-01-15', '2023-01-14'), // age 78 band 75-79 (not 80+)
    ])
    expect(result.husband['80+']).toBe(1)
    expect(result.wife['80+']).toBe(1)
    expect(result.husband['75-79']).toBe(1)
    expect(Object.keys(result.wife)).toContain('75-79')
  })

  it('case 3: leading co-trim drops zero buckets at the front of both series', () => {
    const result = computeAgeAtDivorceDistributions([
      m('2000-01-01', '2021-06-01'), // usia 21 band 20-24
      f('1935-04-04', '2020-05-05'), // usia 85 band 80+
    ])
    expect(Object.keys(result.husband)[0]).toBe('20-24')
    expect(Object.keys(result.husband).at(-1)).toBe('80+')
    expect(Object.keys(result.wife)).toEqual(Object.keys(result.husband))
    expect(Object.keys(result.husband)).not.toContain('15-19')
  })

  it('case 4: trailing co-trim drops zero buckets at the end of both series', () => {
    const result = computeAgeAtDivorceDistributions([
      m('1997-06-01', '2000-07-01'), // usia 3 band 0-4
      f('1980-11-11', '2008-10-10'), // usia 27 band 25-29
    ])
    expect(Object.keys(result.husband)[0]).toBe('0-4')
    expect(Object.keys(result.husband).at(-1)).toBe('25-29')
    expect(Object.keys(result.wife)).toEqual(Object.keys(result.husband))
    expect(Object.keys(result.husband)).not.toContain('30-34')
  })

  it('case 5: two-sided co-trim leaves the range in the middle', () => {
    const result = computeAgeAtDivorceDistributions([
      m('1990-02-02', '2015-03-03'), // usia 25 band 25-29
      f('1960-08-08', '2015-09-09'), // usia 55 band 55-59
    ])
    expect(Object.keys(result.husband)).toEqual([
      '25-29',
      '30-34',
      '35-39',
      '40-44',
      '45-49',
      '50-54',
      '55-59',
    ])
    expect(Object.keys(result.wife)).toEqual(Object.keys(result.husband))
  })

  it('case 6: interior zero bucket preserved', () => {
    const result = computeAgeAtDivorceDistributions([
      m('1985-01-01', '2010-01-01'), // usia 25 band 25-29
      m('1955-01-01', '2010-01-01'), // usia 55 band 55-59
    ])
    expect(Object.keys(result.husband)).toContain('40-44')
    expect(result.husband['40-44']).toBe(0)
    expect(result.wife['40-44']).toBe(0)
  })

  it('case 7: bucket with one zero series preserved when its pair has data', () => {
    const result = computeAgeAtDivorceDistributions([
      m('1999-04-04', '2020-05-05'), // usia 21 band 20-24
      f('1990-02-02', '2020-03-03'), // usia 30 band 30-34
      f('1988-01-01', '2020-02-01'), // usia 32 band 30-34
    ])
    expect(result.husband['30-34']).toBe(0)
    expect(result.wife['30-34']).toBe(2)
    expect(Object.keys(result.husband)).toContain('30-34')
    expect(result.husband['20-24']).toBe(1)
    expect(result.wife['20-24']).toBe(0)
    expect(Object.keys(result.husband)).toContain('20-24')
  })

  it('case 8: non-object entry throws an Error prefixed age-at-divorce with index', () => {
    const bad = [null, 42, 'x', [m('1990-01-01', '2010-01-01')]]
    for (const [i, entry] of bad.entries()) {
      expect(() =>
        computeAgeAtDivorceDistributions([entry as unknown as AgeAtDivorceEntry]),
      ).toThrowError(/age-at-divorce: entries\[0\]/)
      expect(i).toBeGreaterThanOrEqual(0)
    }
  })

  it('case 9: wrongly typed fields (sex, birthDate, divorceDate) throw with prefix', () => {
    expect(() =>
      computeAgeAtDivorceDistributions([
        { sex: 7, birthDate: '1990-01-01', divorceDate: '2010-01-01' } as unknown as AgeAtDivorceEntry,
      ]),
    ).toThrowError(/age-at-divorce: entries\[0\]\.sex/)
    expect(() =>
      computeAgeAtDivorceDistributions([
        { sex: 'M', birthDate: 1990, divorceDate: '2010-01-01' } as unknown as AgeAtDivorceEntry,
      ]),
    ).toThrowError(/age-at-divorce: entries\[0\]\.birthDate/)
    expect(() =>
      computeAgeAtDivorceDistributions([
        { sex: 'F', birthDate: '1990-01-01', divorceDate: true } as unknown as AgeAtDivorceEntry,
      ]),
    ).toThrowError(/age-at-divorce: entries\[0\]\.divorceDate/)
  })

  it('case 10: invalid dates dropped per record into excludedInvalid without throw', () => {
    const result = computeAgeAtDivorceDistributions([
      m('1990-1-1', '2010-01-01'), // format not EXACT
      m('1990-13-01', '2010-01-01'), // month 13
      f('1990-01-01', '2010-00-15'), // month 0
      m('1990-01-32', '2010-01-01'), // day 32
      f(null, '2010-01-01'), // birth null
      m('1990-01-01', null), // divorce null
      m('1990-01-01', '2010-02-30'), // day 30 in February
    ])
    expect(result.excludedInvalid).toBe(7)
    expect(result.husband).toEqual({})
    expect(result.wife).toEqual({})
  })

  it('case 11: valid leap day used and anniversary-aware on 29 February', () => {
    const result = computeAgeAtDivorceDistributions([
      m('2000-02-29', '2025-02-28'), // age 24 band 20-24 (the 29th anniversary not yet passed)
      m('2000-02-29', '2025-03-01'), // usia 25 band 25-29
      f('1996-02-29', '2020-02-29'), // age 24 exactly (the anniversary falls on that very day)
    ])
    expect(result.excludedInvalid).toBe(0)
    expect(result.husband['20-24']).toBe(1)
    expect(result.husband['25-29']).toBe(1)
    expect(result.wife['20-24']).toBe(1)
  })

  it('case 12: 29 February in non leap years rejected (1900 and 2021)', () => {
    const result = computeAgeAtDivorceDistributions([
      m('1900-02-29', '1925-03-01'),
      f('2021-02-29', '2045-03-01'),
    ])
    expect(result.excludedInvalid).toBe(2)
    expect(result.husband).toEqual({})
    expect(result.wife).toEqual({})
  })

  it('case 13: divorceDate before birthDate goes to excludedNegative', () => {
    const result = computeAgeAtDivorceDistributions([
      m('1995-06-15', '1995-06-14'), // one day before birth
      f('1990-01-01', '1980-01-01'),
      m('1990-05-05', '1990-05-05'), // same day: age 0 band 0-4
    ])
    expect(result.excludedNegative).toBe(2)
    expect(result.husband['0-4']).toBe(1)
  })

  it('case 14: sex other than M and F goes to excludedOtherSex', () => {
    const result = computeAgeAtDivorceDistributions([
      { sex: 'X', birthDate: '1990-01-01', divorceDate: '2010-01-01' },
      { sex: '', birthDate: '1990-01-01', divorceDate: '2010-01-01' },
      { sex: 'm', birthDate: '1990-01-01', divorceDate: '2010-01-01' },
      { sex: 'U', birthDate: '1990-01-01', divorceDate: '2010-01-01' },
    ])
    expect(result.excludedOtherSex).toBe(4)
    expect(result.husband).toEqual({})
    expect(result.wife).toEqual({})
  })

  it('case 15: empty input produces both series empty without throw', () => {
    const result = computeAgeAtDivorceDistributions([])
    expect(result.husband).toEqual({})
    expect(result.wife).toEqual({})
    expect(result.excludedInvalid).toBe(0)
    expect(result.excludedNegative).toBe(0)
    expect(result.excludedOtherSex).toBe(0)
  })

  it('case 16: determinism, reversed input order still yields an identical result', () => {
    const entries = [
      m('1960-05-10', '1990-06-01'),
      f('1980-07-20', '2010-07-20'),
      m('1970-03-15', '2000-03-14'),
      f('1950-01-01', '2015-08-09'),
      { sex: 'X', birthDate: '1990-01-01', divorceDate: '2010-01-01' },
      m('bad', '2010-01-01'),
      f('1995-06-15', '1995-06-14'),
    ]
    const a = computeAgeAtDivorceDistributions(entries)
    const b = computeAgeAtDivorceDistributions([...entries].reverse())
    expect(a).toEqual(b)
    expect(Object.keys(a.husband)).toEqual(Object.keys(b.husband))
  })

  it('case 17: key order of both series always ascending per bucket definition', () => {
    const result = computeAgeAtDivorceDistributions([
      m('1955-02-02', '2015-03-03'), // usia 60 band 60-64
      f('1995-09-09', '2015-10-10'), // usia 20 band 20-24
    ])
    const husbandKeys = Object.keys(result.husband)
    const wifeKeys = Object.keys(result.wife)
    const expected = AGE_AT_DIVORCE_BUCKET_KEYS.filter(
      (k) => husbandKeys.includes(k) || wifeKeys.includes(k),
    )
    // Remaining range 20-24 through 60-64 is all present because of the interior.
    expect(husbandKeys).toEqual(expected)
    expect(wifeKeys).toEqual(expected)
    for (let i = 1; i < husbandKeys.length; i += 1) {
      expect(AGE_AT_DIVORCE_BUCKET_KEYS.indexOf(husbandKeys[i] as never)).toBeGreaterThan(
        AGE_AT_DIVORCE_BUCKET_KEYS.indexOf(husbandKeys[i - 1] as never),
      )
    }
  })

  it('case 18: exclusion counters separate and record total consistent', () => {
    const result = computeAgeAtDivorceDistributions([
      m('1990-1-1', '2010-01-01'), // invalid
      m('1990-13-01', '2010-01-01'), // invalid
      f('1995-06-15', '1995-06-14'), // negative
      { sex: 'U', birthDate: '1990-01-01', divorceDate: '2010-01-01' }, // other
      m('1960-05-10', '1990-06-01'), // valid band 30-34
      f('1960-05-10', '1990-06-01'), // valid band 30-34
    ])
    expect(result.excludedInvalid).toBe(2)
    expect(result.excludedNegative).toBe(1)
    expect(result.excludedOtherSex).toBe(1)
    const total = result.husband['30-34'] + result.wife['30-34']
    expect(total).toBe(2)
    expect(2 + 1 + 1 + total).toBe(6)
  })
})
