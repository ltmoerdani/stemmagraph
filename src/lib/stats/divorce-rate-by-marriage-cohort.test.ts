import { describe, expect, it } from 'vitest'
import {
  computeDivorceRateByMarriageCohort,
  type MarriageCohortRecord,
} from './divorce-rate-by-marriage-cohort'

function rec(
  familyId: string,
  marriageDate: string | null,
  divorceDate: string | null,
): MarriageCohortRecord {
  return { familyId, marriageDate, divorceDate }
}

describe('computeDivorceRateByMarriageCohort', () => {
  it('basic multi-cohort distribution sorted ASC', () => {
    const result = computeDivorceRateByMarriageCohort([
      rec('f1', '1965-06-01', null),
      rec('f2', '1972-03-15', '1980-01-10'),
      rec('f3', '1968-11-30', '1975-05-05'),
      rec('f4', '1975-07-04', null),
    ])
    expect(result.cohorts.map((c) => c.cohort)).toEqual(['1960', '1970'])
    expect(result.cohorts[0]).toEqual({
      cohort: '1960',
      married: 2,
      divorced: 1,
      rate: 0.5,
    })
    expect(result.cohorts[1]).toEqual({
      cohort: '1970',
      married: 2,
      divorced: 1,
      rate: 0.5,
    })
    expect(result.totalMarried).toBe(4)
    expect(result.totalDivorced).toBe(2)
    expect(result.undated).toBe(0)
  })

  it('shuffled input order yields identical output (determinism)', () => {
    const input = [
      rec('f1', '1951-01-01', '1955-06-01'),
      rec('f2', '1999-12-31', null),
      rec('f3', '1955-05-05', '1960-01-01'),
      rec('f4', '1990-06-15', '1995-03-03'),
    ]
    const a = computeDivorceRateByMarriageCohort(input)
    const b = computeDivorceRateByMarriageCohort([...input].reverse())
    expect(a).toEqual(b)
  })

  it('single cohort', () => {
    const result = computeDivorceRateByMarriageCohort([
      rec('f1', '2001-02-02', null),
      rec('f2', '2003-04-04', '2009-09-09'),
    ])
    expect(result.cohorts).toHaveLength(1)
    expect(result.cohorts[0].cohort).toBe('2000')
    expect(result.cohorts[0].married).toBe(2)
    expect(result.cohorts[0].divorced).toBe(1)
    expect(result.cohorts[0].rate).toBe(0.5)
  })

  it('empty input', () => {
    const result = computeDivorceRateByMarriageCohort([])
    expect(result.cohorts).toEqual([])
    expect(result.totalMarried).toBe(0)
    expect(result.totalDivorced).toBe(0)
    expect(result.undated).toBe(0)
  })

  it('all marriageDate null yields only undated', () => {
    const result = computeDivorceRateByMarriageCohort([
      rec('f1', null, null),
      rec('f2', null, null),
    ])
    expect(result.cohorts).toEqual([])
    expect(result.undated).toBe(2)
    expect(result.totalMarried).toBe(0)
  })

  it('mixed dated, undated, and surviving: divorceDate null enters the denominator', () => {
    const result = computeDivorceRateByMarriageCohort([
      rec('f1', '1980-01-01', null),
      rec('f2', '1981-02-01', '1985-03-01'),
      rec('f3', null, null),
      rec('f4', '1982-03-01', '1986-04-01'),
    ])
    expect(result.undated).toBe(1)
    expect(result.cohorts[0]).toMatchObject({ cohort: '1980', married: 3, divorced: 2 })
    expect(result.cohorts[0].rate).toBe(0.67)
  })

  it('duplicate familyId still counted twice', () => {
    const result = computeDivorceRateByMarriageCohort([
      rec('dup', '1970-05-05', '1975-05-05'),
      rec('dup', '1970-06-06', null),
    ])
    expect(result.cohorts[0].married).toBe(2)
    expect(result.cohorts[0].divorced).toBe(1)
  })

  it('rate correct 1 of 4 = 0.25 and 1 of 3 = 0.33 rounded to 2 decimals', () => {
    const r1 = computeDivorceRateByMarriageCohort([
      rec('f1', '1950-01-01', null),
      rec('f2', '1951-01-01', null),
      rec('f3', '1952-01-01', null),
      rec('f4', '1953-01-01', '1954-01-01'),
    ])
    expect(r1.cohorts[0].rate).toBe(0.25)
    const r2 = computeDivorceRateByMarriageCohort([
      rec('g1', '1960-01-01', null),
      rec('g2', '1961-01-01', '1963-01-01'),
      rec('g3', '1962-01-01', null),
    ])
    expect(r2.cohorts[0].rate).toBe(0.33)
  })

  it('a cohort with rate 0 and a cohort with rate 1', () => {
    const result = computeDivorceRateByMarriageCohort([
      rec('f1', '1940-01-01', null),
      rec('f2', '1941-01-01', null),
      rec('f3', '1950-01-01', '1951-01-01'),
    ])
    expect(result.cohorts).toHaveLength(2)
    expect(result.cohorts[0]).toMatchObject({ cohort: '1940', married: 2, divorced: 0, rate: 0 })
    expect(result.cohorts[1]).toMatchObject({ cohort: '1950', married: 1, divorced: 1, rate: 1 })
  })

  it('divorceDate without marriageDate throws', () => {
    expect(() =>
      computeDivorceRateByMarriageCohort([rec('f1', null, '1980-01-01')]),
    ).toThrowError(/divorceDate without marriageDate/)
  })

  it('divorceDate before marriageDate throws', () => {
    expect(() =>
      computeDivorceRateByMarriageCohort([
        rec('f1', '1980-05-05', '1979-01-01'),
      ]),
    ).toThrowError(/before marriageDate/)
  })

  it('divorceDate equal to marriageDate is VALID', () => {
    const result = computeDivorceRateByMarriageCohort([
      rec('f1', '1980-05-05', '1980-05-05'),
    ])
    expect(result.cohorts[0].divorced).toBe(1)
  })

  it('throws when records is not an array', () => {
    expect(() => computeDivorceRateByMarriageCohort('bukan')).toThrowError(/must be an array/)
  })

  it('throws when an entry is not an object', () => {
    expect(() =>
      computeDivorceRateByMarriageCohort([42]),
    ).toThrowError(/not an object/)
    expect(() =>
      computeDivorceRateByMarriageCohort([null]),
    ).toThrowError(/not an object/)
    expect(() =>
      computeDivorceRateByMarriageCohort([['x']]),
    ).toThrowError(/not an object/)
  })

  it('throws when familyId is empty or of the wrong type', () => {
    expect(() =>
      computeDivorceRateByMarriageCohort([rec('', '1980-01-01', null)]),
    ).toThrowError(/familyId must not be an empty string/)
    expect(() =>
      computeDivorceRateByMarriageCohort([
        { familyId: 7, marriageDate: '1980-01-01', divorceDate: null },
      ]),
    ).toThrowError(/familyId must be a string/)
  })

  it('throws on a wrong-typed marriageDate', () => {
    expect(() =>
      computeDivorceRateByMarriageCohort([
        { familyId: 'f1', marriageDate: 1980, divorceDate: null },
      ]),
    ).toThrowError(/marriageDate must be a string or null/)
  })

  it('throws on a malformed marriageDate', () => {
    expect(() =>
      computeDivorceRateByMarriageCohort([rec('f1', '1980/01/01', null)]),
    ).toThrowError(/format is not YYYY-MM-DD/)
  })

  it('throws on a wrongly typed divorceDate and on a wrong format', () => {
    expect(() =>
      computeDivorceRateByMarriageCohort([
        { familyId: 'f1', marriageDate: '1980-01-01', divorceDate: 99 },
      ]),
    ).toThrowError(/divorceDate must be a string or null/)
    expect(() =>
      computeDivorceRateByMarriageCohort([
        { familyId: 'f1', marriageDate: '1980-01-01', divorceDate: '01-01-1980' },
      ]),
    ).toThrowError(/format is not YYYY-MM-DD/)
  })

  it('throws on month 00 and 13 in both dates', () => {
    expect(() =>
      computeDivorceRateByMarriageCohort([rec('f1', '1980-00-10', null)]),
    ).toThrowError(/month out of range 1..12/)
    expect(() =>
      computeDivorceRateByMarriageCohort([rec('f1', '1980-13-10', null)]),
    ).toThrowError(/month out of range 1..12/)
    expect(() =>
      computeDivorceRateByMarriageCohort([rec('f1', '1980-05-05', '1980-00-10')]),
    ).toThrowError(/month out of range 1..12/)
    expect(() =>
      computeDivorceRateByMarriageCohort([rec('f1', '1980-05-05', '1980-13-10')]),
    ).toThrowError(/month out of range 1..12/)
  })

  it('29 Feb in a leap year VALID, in a non leap year throws', () => {
    expect(() =>
      computeDivorceRateByMarriageCohort([rec('f1', '1980-02-29', null)]),
    ).not.toThrow()
    expect(() =>
      computeDivorceRateByMarriageCohort([rec('f1', '1979-02-29', null)]),
    ).toThrowError(/is not a valid calendar date/)
    expect(() =>
      computeDivorceRateByMarriageCohort([rec('f1', '1980-05-05', '2000-02-29')]),
    ).not.toThrow()
    expect(() =>
      computeDivorceRateByMarriageCohort([rec('f1', '1980-05-05', '1900-02-29')]),
    ).toThrowError(/is not a valid calendar date/)
  })

  it('an invalid calendar date throws: 31 Feb and 31 April', () => {
    expect(() =>
      computeDivorceRateByMarriageCohort([rec('f1', '1981-02-31', null)]),
    ).toThrowError(/is not a valid calendar date/)
    expect(() =>
      computeDivorceRateByMarriageCohort([rec('f1', '1980-05-05', '1985-04-31')]),
    ).toThrowError(/is not a valid calendar date/)
  })

  it('decade boundary 1900 and 1909 stay 1900, 1910 moves to 1910', () => {
    const result = computeDivorceRateByMarriageCohort([
      rec('f1', '1900-01-01', null),
      rec('f2', '1909-12-31', null),
      rec('f3', '1910-01-01', null),
    ])
    expect(result.cohorts.map((c) => c.cohort)).toEqual(['1900', '1910'])
    expect(result.cohorts[0].married).toBe(2)
    expect(result.cohorts[1].married).toBe(1)
  })

  it('4 digit boundary years, 0001 decade 0 with label 0, 9999 decade 9990', () => {
    const result = computeDivorceRateByMarriageCohort([
      rec('f1', '0001-01-01', null),
      rec('f2', '9999-12-31', null),
    ])
    expect(result.cohorts.map((c) => c.cohort)).toEqual(['0', '9990'])
  })
})
