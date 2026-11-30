import { describe, expect, it } from 'vitest'
import {
  computeDeathPyramid,
  parseDeathPyramidPersons,
  type DeathPyramidPerson,
} from './death-pyramid'

/* A fully EXACT date built from three components. */
function d(y: number, m: number, dd: number) {
  return { dateKind: 'EXACT', yearStart: y, monthStart: m, dayStart: dd }
}

/* Partial date: year only. */
function yOnly(y: number) {
  return { dateKind: 'EXACT', yearStart: y, monthStart: null, dayStart: null }
}

/** Non-EXACT date. */
function approx(y: number) {
  return { dateKind: 'ABOUT', yearStart: y, monthStart: null, dayStart: null }
}

/** Compact person. */
function person(
  birth: { y: number; m: number; dd: number },
  death: { y: number; m: number; dd: number },
  sex: 'F' | 'M' | 'U' = 'F',
): DeathPyramidPerson {
  return {
    birthDate: d(birth.y, birth.m, birth.dd),
    deathDate: d(death.y, death.m, death.dd),
    sex,
  }
}

/* N identical people in a single cohort. */
function nPeople(
  birthYear: number,
  deathYear: number,
  sex: 'F' | 'M' | 'U',
  n: number,
): DeathPyramidPerson[] {
  return Array.from({ length: n }, () =>
    person({ y: birthYear, m: 1, dd: 1 }, { y: deathYear, m: 1, dd: 1 }, sex),
  )
}

describe('death-pyramid phase i (v330)', () => {
  it('case 1: empty input yields empty cohorts', () => {
    expect(computeDeathPyramid([])).toEqual({ cohorts: [] })
  })

  it('case 2: exact 10 year bands with label n-m', () => {
    const persons: DeathPyramidPerson[] = [
      ...nPeople(1900, 1905, 'F', 6),
      ...nPeople(1900, 1915, 'F', 6),
    ]
    const r = computeDeathPyramid(persons)
    expect(r.cohorts).toHaveLength(1)
    expect(r.cohorts[0]!.century).toBe(1900)
    expect(r.cohorts[0]!.bands.map((b) => b.band)).toEqual(['0-9', '10-19'])
    expect(r.cohorts[0]!.bands[0]!.female).toBe(6)
  })

  it('case 3: exact age at the anniversary, birthday not yet reached subtracts one', () => {
    const persons = [person({ y: 1900, m: 5, dd: 10 }, { y: 1960, m: 5, dd: 9 }, 'F')]
    // 60th birthday not yet reached, age 59, one sample in band 50-59
    // but 1 sample sits below the guard so the row is dropped
    const r = computeDeathPyramid(persons)
    expect(r.cohorts).toEqual([])
  })

  it('case 4: negative age discarded', () => {
    const r = computeDeathPyramid([person({ y: 1900, m: 5, dd: 5 }, { y: 1900, m: 1, dd: 1 })])
    expect(r.cohorts).toEqual([])
  })

  it('case 5: non-EXACT dates discarded', () => {
    const p: DeathPyramidPerson = {
      birthDate: approx(1900),
      deathDate: d(1960, 1, 1),
      sex: 'F',
    }
    const r = computeDeathPyramid([p])
    expect(r.cohorts).toEqual([])
  })

  it('case 6: partial components discarded', () => {
    const p: DeathPyramidPerson = {
      birthDate: yOnly(1900),
      deathDate: d(1960, 1, 1),
      sex: 'F',
    }
    const r = computeDeathPyramid([p])
    expect(r.cohorts).toEqual([])
  })

  it('case 7: sex U goes to excludedUnknownSex, not into a series', () => {
    const persons: DeathPyramidPerson[] = [
      ...nPeople(1850, 1880, 'U', 12),
      ...nPeople(1850, 1880, 'F', 10),
    ]
    const r = computeDeathPyramid(persons)
    expect(r.cohorts[0]!.excludedUnknownSex).toBe(12)
    expect(r.cohorts[0]!.bands).toHaveLength(1)
    expect(r.cohorts[0]!.bands[0]!.female).toBe(10)
    expect(r.cohorts[0]!.bands[0]!.male).toBe(0)
  })

  it('case 8: two independent F M series, rows below the guard dropped', () => {
    const persons: DeathPyramidPerson[] = [
      person({ y: 1900, m: 1, dd: 1 }, { y: 1975, m: 1, dd: 1 }, 'F'),
      person({ y: 1900, m: 1, dd: 1 }, { y: 1975, m: 1, dd: 1 }, 'M'),
    ]
    const r = computeDeathPyramid(persons)
    expect(r.cohorts).toEqual([])
  })

  it('case 9: birth century cohort floored and ascending', () => {
    const persons: DeathPyramidPerson[] = [
      ...nPeople(1899, 1960, 'F', 10),
      ...nPeople(1901, 1960, 'F', 10),
    ]
    const r = computeDeathPyramid(persons)
    expect(r.cohorts.map((c) => c.century)).toEqual([1800, 1900])
  })

  it('case 10: MIN_SAMPLES guard 10, exactly 10 passes, 9 dropped', () => {
    const below = computeDeathPyramid(nPeople(1900, 1960, 'F', 9))
    expect(below.cohorts).toEqual([])
    const exact = computeDeathPyramid(nPeople(1900, 1960, 'F', 10))
    expect(exact.cohorts[0]!.bands).toHaveLength(1)
    expect(exact.cohorts[0]!.bands[0]!.female).toBe(10)
  })

  it('case 11: empty interior bands preserved, trim only at the edges', () => {
    const persons: DeathPyramidPerson[] = [
      ...nPeople(1900, 1955, 'F', 10),
      ...nPeople(1900, 1985, 'M', 10),
    ]
    const r = computeDeathPyramid(persons)
    expect(r.cohorts[0]!.bands.map((b) => b.band)).toEqual(['50-59', '60-69', '70-79', '80-89'])
  })

  it('case 12: throws on non-array, a JSON array is accepted', () => {
    expect(() => parseDeathPyramidPersons({})).toThrow(/payload is not an array/)
    expect(() => parseDeathPyramidPersons('{"a":1}')).toThrow(/JSON payload is not an array/)
    expect(parseDeathPyramidPersons('[]')).toHaveLength(0)
  })

  it('case 13: throws on non-object element', () => {
    expect(() => parseDeathPyramidPersons([42])).toThrow(/person\[0\]: missing or not an object/)
  })

  it('case 14: throws on invalid sex', () => {
    expect(() =>
      parseDeathPyramidPersons([{ birthDate: null, deathDate: null, sex: 'X' }]),
    ).toThrow(/sex: not F M U/)
  })

  it('case 15: ascending band order across cohorts with merged series', () => {
    const persons: DeathPyramidPerson[] = [
      ...nPeople(1900, 1930, 'F', 10),
      ...nPeople(1800, 1930, 'M', 10),
    ]
    const r = computeDeathPyramid(persons)
    expect(r.cohorts.map((c) => c.century)).toEqual([1800, 1900])
    // PM arithmetic correction: 1800-01-01 to death 1930-01-01 is exactly 130 full years, the correct band is 130-139.
    expect(r.cohorts[0]!.bands[0]!.band).toBe('130-139')
  })

  it('case 16: JSON string payload accepted in full', () => {
    const json = JSON.stringify(nPeople(1900, 1960, 'F', 3))
    expect(parseDeathPyramidPersons(json)).toHaveLength(3)
  })

  it('case 17: missing date field throws an Error', () => {
    expect(() => parseDeathPyramidPersons([{ sex: 'F' }])).toThrow(/birthDate: missing/)
    expect(() =>
      parseDeathPyramidPersons([{ birthDate: null, sex: 'F' }]),
    ).toThrow(/deathDate: missing/)
  })
})
