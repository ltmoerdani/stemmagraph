import { describe, expect, it } from 'vitest'
import {
  computeMultipleBirthRate,
  parseFamilyBirthGroups,
  type FamilyBirth,
  type FamilyBirthGroup,
} from './multiple-birth-rate'

/* Full birth on one line; null => partial/undated. */
function b(year: number | null, month: number | null, day: number | null): FamilyBirth {
  return { birthYear: year, birthMonth: month, birthDay: day }
}

function fam(familyId: string, ...births: FamilyBirth[]): FamilyBirthGroup {
  return { familyId, births }
}

/* Tuple [y, m, d]; null on any component means partial. */
type Ymd = [number | null, number | null, number | null]

function groupOf(familyId: string, members: Ymd[]): FamilyBirthGroup {
  return fam(familyId, ...members.map(([y, m, d]) => b(y, m, d)))
}

describe('parseFamilyBirthGroups', () => {
  it('payload not an array: the thrown Error names the payload', () => {
    expect(() => parseFamilyBirthGroups({})).toThrow(/payload/)
  })

  it('non-object element: throws an Error with the family index', () => {
    expect(() => parseFamilyBirthGroups([42])).toThrow(/family\[0\]/)
  })

  it('non-string familyId: throws an Error with the field name', () => {
    expect(() => parseFamilyBirthGroups([{ familyId: 7, births: [] }])).toThrow(
      /family\[0\]\.familyId/,
    )
  })

  it('non-array births: throws an Error with the field name', () => {
    expect(() => parseFamilyBirthGroups([{ familyId: 'F1', births: 'x' }])).toThrow(
      /family\[0\]\.births/,
    )
  })

  it('date field that is not number/null: throws an Error with a double index', () => {
    // Deliberately malformed payload (month x): tests runtime parser validation, so
    // the tuple is widened through unknown, the case is not removed.
    const payload = [groupOf('F1', [[2000, 1, 1]]), groupOf('F2', [[2000, 'x', 1] as unknown as Ymd])]
    expect(() => parseFamilyBirthGroups(payload)).toThrow(
      /family\[1\]\.births\[0\]\.birthMonth/,
    )
  })

  it('valid payload: the structure passes the parser intact', () => {
    const payload = [groupOf('F1', [[1999, 12, 31], [1999, 12, 31]])]
    expect(parseFamilyBirthGroups(payload)).toEqual(payload)
  })
})

describe('computeMultipleBirthRate', () => {
  it('empty input: payload intact without throw', () => {
    expect(computeMultipleBirthRate([])).toEqual({
      centuries: [],
      series: [],
      totalBirths: 0,
      datedBirths: 0,
      multipleBirths: 0,
    })
  })

  it('twins exactly 0 days apart: multiplicity 2, count 2', () => {
    const result = computeMultipleBirthRate([
      groupOf('F1', [[1980, 5, 10], [1980, 5, 10]]),
    ])
    expect(result.multipleBirths).toBe(2)
    expect(result.series).toEqual([
      { multiplicity: 2, cells: [{ centuryStart: 1900, sharePct: 100, count: 2 }] },
    ])
  })

  it('couples one day apart still count as twins', () => {
    const result = computeMultipleBirthRate([
      groupOf('F1', [[1980, 5, 10], [1980, 5, 11]]),
    ])
    expect(result.multipleBirths).toBe(2)
    expect(result.series).toHaveLength(1)
    expect(result.series[0].multiplicity).toBe(2)
  })

  it('2 days apart: DROPPED, not a multiple birth', () => {
    const result = computeMultipleBirthRate([
      groupOf('F1', [[1980, 5, 10], [1980, 5, 12]]),
    ])
    expect(result.multipleBirths).toBe(0)
    expect(result.series).toEqual([])
    expect(result.datedBirths).toBe(2)
  })

  it('across midnight from 31 Dec to 1 Jan: a 1 day difference, still twins', () => {
    const result = computeMultipleBirthRate([
      groupOf('F1', [[1999, 12, 31], [2000, 1, 1]]),
    ])
    expect(result.multipleBirths).toBe(2)
    // Cross-century: the century of the FIRST member's birth (1999 => 1900). Base
    // only 1 dated birth in the 1900 century (the 2000 birth belongs to its own century),
    // so share 2/1*100 = 200: an arithmetic consequence of the contract.
    expect(result.series[0].cells).toEqual([
      { centuryStart: 1900, sharePct: 200, count: 2 },
    ])
  })

  it('transitive triplet: A-B twins, B-C twins, A-C 2 days apart', () => {
    const result = computeMultipleBirthRate([
      groupOf('F1', [[1980, 5, 10], [1980, 5, 11], [1980, 5, 12]]),
    ])
    expect(result.multipleBirths).toBe(3)
    expect(result.series).toHaveLength(1)
    expect(result.series[0].multiplicity).toBe(3)
    expect(result.series[0].cells[0].count).toBe(3)
  })

  it('multiplicity 4: four chained births 1 day apart', () => {
    const result = computeMultipleBirthRate([
      fam('F1', b(2001, 3, 1), b(2001, 3, 2), b(2001, 3, 3), b(2001, 3, 4)),
    ])
    expect(result.series).toEqual([
      { multiplicity: 4, cells: [{ centuryStart: 2000, sharePct: 100, count: 4 }] },
    ])
  })

  it('partial dates are VALID and counted as undated', () => {
    const result = computeMultipleBirthRate([
      groupOf('F1', [[1980, 5, null], [1980, 5, 10]]),
      groupOf('F2', [[null, 5, 10]]),
    ])
    expect(result.totalBirths).toBe(3)
    expect(result.datedBirths).toBe(1)
    expect(result.multipleBirths).toBe(0)
    expect(result.series).toEqual([])
  })

  it('sharePct rounded to 1 decimal', () => {
    // 2 multiple births out of 7 dated births: 2/7*100 = 28.571 => 28.6
    // after rounding to 1 decimal.
    const result = computeMultipleBirthRate([
      groupOf('F1', [[1980, 1, 1], [1980, 1, 1]]),
      groupOf('F2', [[1981, 1, 1]]),
      groupOf('F3', [[1982, 1, 1]]),
      groupOf('F4', [[1983, 1, 1]]),
      groupOf('F5', [[1984, 1, 1]]),
      groupOf('F6', [[1985, 1, 1]]),
    ])
    expect(result.datedBirths).toBe(7)
    expect(result.series[0].cells[0].sharePct).toBe(28.6)
  })

  it('multi-century: cells only with count > 0, sorted centuryStart ascending', () => {
    const result = computeMultipleBirthRate([
      groupOf('F1', [[1850, 1, 1], [1850, 1, 1]]),
      groupOf('F2', [[2050, 1, 1], [2050, 1, 1]]),
      groupOf('F3', [[1950, 1, 1]]),
    ])
    expect(result.centuries).toEqual([
      { start: 1800, label: '1800-1899' },
      { start: 1900, label: '1900-1999' },
      { start: 2000, label: '2000-2099' },
    ])
    expect(result.series[0].cells.map((cell) => cell.centuryStart)).toEqual([1800, 2000])
  })

  it('determinism: input array order does not change the output', () => {
    const a = groupOf('F1', [[1980, 5, 10], [1980, 5, 11]])
    const c = groupOf('F3', [[1850, 1, 1], [1850, 1, 1]])
    const forward = computeMultipleBirthRate([a, c])
    const backward = computeMultipleBirthRate([c, a])
    expect(backward).toEqual(forward)
    // Absolute values are verified as well, not only relations.
    expect(forward.series.map((entry) => entry.multiplicity)).toEqual([2])
  })

  it('different families with simultaneous births: NOT merged', () => {
    const result = computeMultipleBirthRate([
      groupOf('F1', [[1980, 5, 10]]),
      groupOf('F2', [[1980, 5, 10]]),
    ])
    expect(result.multipleBirths).toBe(0)
    expect(result.series).toEqual([])
  })

  it('multiplicity 3 in two different centuries enters one series', () => {
    const result = computeMultipleBirthRate([
      groupOf('F1', [[1900, 1, 1], [1900, 1, 1], [1900, 1, 2]]),
      groupOf('F2', [[2000, 1, 1], [2000, 1, 1], [2000, 1, 2]]),
    ])
    expect(result.series).toEqual([
      {
        multiplicity: 3,
        cells: [
          { centuryStart: 1900, sharePct: 100, count: 3 },
          { centuryStart: 2000, sharePct: 100, count: 3 },
        ],
      },
    ])
  })

  it('century label uses the start-start+99 format', () => {
    const result = computeMultipleBirthRate([groupOf('F1', [[2000, 1, 1]])])
    expect(result.centuries).toEqual([{ start: 2000, label: '2000-2099' }])
  })

  it('totalBirths covers every birth including undated', () => {
    const result = computeMultipleBirthRate([
      groupOf('F1', [[1980, 5, 10], [1980, 5, 10], [null, null, null]]),
    ])
    expect(result.totalBirths).toBe(3)
    expect(result.datedBirths).toBe(2)
    expect(result.multipleBirths).toBe(2)
  })
})
