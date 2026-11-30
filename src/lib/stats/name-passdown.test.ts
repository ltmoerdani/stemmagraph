import { describe, expect, it } from 'vitest'

import {
  computeSameSexNamePassdown,
  type NamePassdownPair,
} from './name-passdown'

function pair(
  parentGivn: string,
  childGivn: string,
  childBirthYear: number | null,
  parentSex: string | null
): NamePassdownPair {
  return { parentGivn, childGivn, childBirthYear, parentSex }
}

function repeat(n: number, make: (i: number) => NamePassdownPair): NamePassdownPair[] {
  return Array.from({ length: n }, (_, i) => make(i))
}

describe('computeSameSexNamePassdown', () => {
  it('case 1: empty array yields empty categories, fatherSon and motherDaughter', () => {
    expect(computeSameSexNamePassdown([])).toEqual({
      categories: [],
      fatherSon: [],
      motherDaughter: [],
    })
  })

  it('case 2: strict parser, null, undefined, and object input throw an Error', () => {
    expect(() => computeSameSexNamePassdown(null as unknown as NamePassdownPair[])).toThrow(Error)
    expect(() => computeSameSexNamePassdown(undefined as unknown as NamePassdownPair[])).toThrow(Error)
    expect(() => computeSameSexNamePassdown({} as unknown as NamePassdownPair[])).toThrow(Error)
  })

  it('case 3: childBirthYear null, 0, NaN cause the couple to be dropped', () => {
    const pairs = [
      pair('Johann', 'Johann', null, 'M'),
      pair('Johann', 'Johann', 0, 'M'),
      pair('Johann', 'Johann', Number.NaN, 'M'),
    ]
    expect(computeSameSexNamePassdown(pairs)).toEqual({
      categories: [],
      fatherSon: [],
      motherDaughter: [],
    })
  })

  it('case 4: parentSex U, null, or other than M/F cause the couple to be dropped', () => {
    const pairs = [
      pair('Johann', 'Johann', 1850, 'U'),
      pair('Johann', 'Johann', 1851, null),
      pair('Johann', 'Johann', 1852, 'x'),
    ]
    expect(computeSameSexNamePassdown(pairs)).toEqual({
      categories: [],
      fatherSon: [],
      motherDaughter: [],
    })
  })

  it('case 5: lowercase parentSex m and f accepted and enter the right series', () => {
    const pairs = [
      pair('Johann', 'Johann', 1850, 'm'),
      pair('Maria', 'Maria', 1850, 'f'),
    ]
    const result = computeSameSexNamePassdown(pairs)
    expect(result.categories).toEqual([1800])
    expect(result.fatherSon).toEqual([null])
    expect(result.motherDaughter).toEqual([null])
  })

  it('case 6: diacritic folding, plain Jose vs accented Jose still match', () => {
    const pairs = repeat(10, () => pair('Jose', 'Jos\u00e9', 1905, 'M'))
    const result = computeSameSexNamePassdown(pairs)
    expect(result.categories).toEqual([1900])
    expect(result.fatherSon).toEqual([1])
  })

  it('case 7: single letter initials discarded, match via Friedrich, no false match', () => {
    const matchPairs = repeat(10, () => pair('J. Friedrich', 'Friedrich', 1860, 'M'))
    const matched = computeSameSexNamePassdown(matchPairs)
    expect(matched.fatherSon).toEqual([1])

    const noMatchPairs = repeat(10, () => pair('J. Friedrich', 'Heinrich', 1860, 'M'))
    const notMatched = computeSameSexNamePassdown(noMatchPairs)
    expect(notMatched.fatherSon).toEqual([0])

  })

  it('case 8: mid token match, Johann Friedrich vs Wilhelm Friedrich', () => {
    const pairs = repeat(10, () => pair('Johann Friedrich', 'Wilhelm Friedrich', 1871, 'M'))
    const result = computeSameSexNamePassdown(pairs)
    expect(result.fatherSon).toEqual([1])
  })

  it('case 9: cohort of 9 couples below the floor of 10, null value, century stays on the axis', () => {
    const pairs = repeat(9, (i) => pair('Johann', 'Johann', 1800 + i, 'M'))
    const result = computeSameSexNamePassdown(pairs)
    expect(result.categories).toEqual([1800])
    expect(result.fatherSon).toEqual([null])
    expect(result.motherDaughter).toEqual([null])
  })

  it('case 10: cohort of exactly 10 with 7 matches yields fraction 0.7', () => {
    const pairs = repeat(10, (i) =>
      i < 7 ? pair('Johann', 'Johann', 1855, 'M') : pair('Johann', 'Peter', 1855, 'M')
    )
    const result = computeSameSexNamePassdown(pairs)
    expect(result.fatherSon).toEqual([0.7])
  })

  it('case 11: fraction rounded to 4 decimals, 4 of 12 = 0.3333', () => {
    const pairs = repeat(12, (i) =>
      i % 3 === 0 ? pair('Maria', 'Maria', 1633, 'F') : pair('Maria', 'Anna', 1633, 'F')
    )
    const result = computeSameSexNamePassdown(pairs)
    expect(result.motherDaughter).toEqual([0.3333])
  })

  it('case 12: two independent series, the fatherSon century stays in categories, motherDaughter null', () => {
    const pairs = repeat(10, () => pair('Johann', 'Johann', 1850, 'M'))
    pairs.push(pair('Maria', 'Anna', 1750, 'F'))
    const result = computeSameSexNamePassdown(pairs)
    expect(result.categories).toEqual([1700, 1800])
    expect(result.fatherSon).toEqual([null, 1])
    expect(result.motherDaughter).toEqual([null, null])
  })

  it('case 13: negative BCE year -50 folds to century -100 and sorts ascending', () => {
    const pairs = repeat(10, () => pair('Kleopatra', 'kleopatra', -50, 'F'))
    pairs.push(...repeat(10, () => pair('Johann', 'Johann', 1850, 'M')))
    const result = computeSameSexNamePassdown(pairs)
    expect(result.categories).toEqual([-100, 1800])
    expect(result.motherDaughter).toEqual([1, null])
    expect(result.fatherSon).toEqual([null, 1])
  })

  it('case 14: excess whitespace trimmed and case folded, JOHANN vs johann match', () => {
    const pairs = repeat(10, () => pair('  JOHANN   Friedrich ', '  johann  ', 1889, 'M'))
    const result = computeSameSexNamePassdown(pairs)
    expect(result.categories).toEqual([1800])
    expect(result.fatherSon).toEqual([1])
  })
})
