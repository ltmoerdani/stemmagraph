/**
 * Test v335 births-by-zodiac phase i: vitest cases from the contract
 * drafts/kontrak-stg-v335-births-by-zodiac-2026-10-21.md. Test-only,
 * pure: no DB, no network, no system clock so it is
 * fully deterministic.
 */
import { describe, expect, it } from 'vitest'
import { computeBirthsByZodiac, type BirthZodiacEntry } from './birth-zodiac'

function d(year: number, month: number, day: number): BirthZodiacEntry {
  return { birthDate: { year, month, day } }
}

function labelOf(month: number, day: number): string {
  const result = computeBirthsByZodiac([d(2001, month, day)])
  return result.items[0]?.label ?? ''
}

describe('birth-zodiac phase i', () => {
  it('case 1: empty input yields a zeroed payload', () => {
    expect(computeBirthsByZodiac([])).toEqual({
      items: [],
      totalDated: 0,
      excludedEmpty: 0,
    })
  })

  it('case 2: representative Aries and Pisces boundaries (3/21, 3/20)', () => {
    expect(labelOf(3, 21)).toBe('Aries')
    expect(labelOf(3, 20)).toBe('Pisces')
  })

  it('case 3: Capricorn boundary crossing the new year (12/22, 1/19)', () => {
    expect(labelOf(12, 22)).toBe('Capricorn')
    expect(labelOf(1, 19)).toBe('Capricorn')
  })

  it('case 4: Aquarius boundary (1/20, 2/18)', () => {
    expect(labelOf(1, 20)).toBe('Aquarius')
    expect(labelOf(2, 18)).toBe('Aquarius')
  })

  it('case 5: upper Pisces boundary (2/19)', () => {
    expect(labelOf(2, 19)).toBe('Pisces')
  })

  it('case 6: Sagittarius and Scorpio boundaries (11/22, 11/21)', () => {
    expect(labelOf(11, 22)).toBe('Sagittarius')
    expect(labelOf(11, 21)).toBe('Scorpio')
  })

  it('case 7: lower and upper edges of all 12 signs exactly one day apart', () => {
    const pasangan: Array<[number, number, string]> = [
      [3, 21, 'Aries'],
      [4, 19, 'Aries'],
      [4, 20, 'Taurus'],
      [5, 20, 'Taurus'],
      [5, 21, 'Gemini'],
      [6, 20, 'Gemini'],
      [6, 21, 'Cancer'],
      [7, 22, 'Cancer'],
      [7, 23, 'Leo'],
      [8, 22, 'Leo'],
      [8, 23, 'Virgo'],
      [9, 22, 'Virgo'],
      [9, 23, 'Libra'],
      [10, 22, 'Libra'],
      [10, 23, 'Scorpio'],
      [11, 21, 'Scorpio'],
      [11, 22, 'Sagittarius'],
      [12, 21, 'Sagittarius'],
      [12, 22, 'Capricorn'],
      [1, 19, 'Capricorn'],
      [1, 20, 'Aquarius'],
      [2, 18, 'Aquarius'],
      [2, 19, 'Pisces'],
      [3, 20, 'Pisces'],
    ]
    const result = computeBirthsByZodiac(pasangan.map(([m, day]) => d(2001, m, day)))
    expect(result.totalDated).toBe(24)
    expect(result.excludedEmpty).toBe(0)
    expect(result.items.map((i) => i.label)).toEqual([
      'Aquarius',
      'Aries',
      'Cancer',
      'Capricorn',
      'Gemini',
      'Leo',
      'Libra',
      'Pisces',
      'Sagittarius',
      'Scorpio',
      'Taurus',
      'Virgo',
    ])
    expect(result.items.every((i) => i.count === 2)).toBe(true)
  })

  it('case 8: 29 February leap year 2000 valid and falls in Pisces', () => {
    const result = computeBirthsByZodiac([d(2000, 2, 29)])
    expect(result.items).toEqual([{ label: 'Pisces', count: 1 }])
    expect(result.totalDated).toBe(1)
  })

  it('case 9: 29 February non leap year 2001 throws', () => {
    expect(() => computeBirthsByZodiac([d(2001, 2, 29)])).toThrow(/day/)
  })

  it('case 10: 29 February century 1900 throws (Gregorian leap rule)', () => {
    expect(() => computeBirthsByZodiac([d(1900, 2, 29)])).toThrow(/day/)
  })

  it('case 11: aggregate over several entries sorted by count desc', () => {
    const result = computeBirthsByZodiac([
      d(1990, 3, 21),
      d(1991, 4, 1),
      d(1992, 4, 10),
      d(1980, 7, 23),
      d(1981, 8, 1),
      d(1970, 8, 23),
    ])
    expect(result.items).toEqual([
      { label: 'Aries', count: 3 },
      { label: 'Leo', count: 2 },
      { label: 'Virgo', count: 1 },
    ])
    expect(result.totalDated).toBe(6)
    expect(result.excludedEmpty).toBe(0)
  })

  it('case 12: count ties sorted alphabetical asc based on the lowercase label', () => {
    const result = computeBirthsByZodiac([
      d(1990, 8, 25),
      d(1991, 9, 1),
      d(1980, 4, 2),
      d(1981, 4, 15),
      d(1970, 5, 5),
    ])
    expect(result.items).toEqual([
      { label: 'Aries', count: 2 },
      { label: 'Virgo', count: 2 },
      { label: 'Taurus', count: 1 },
    ])
  })

  it('case 13: shuffled input order does not change the output', () => {
    const a = [d(1990, 3, 21), d(1991, 4, 1), d(1992, 4, 10)]
    const b = [d(1992, 4, 10), d(1990, 3, 21), d(1991, 4, 1)]
    expect(computeBirthsByZodiac(a)).toEqual(computeBirthsByZodiac(b))
  })

  it('case 14: partial and empty dates go to excludedEmpty', () => {
    const result = computeBirthsByZodiac([
      { birthDate: { year: 1990, month: 3 } },
      { birthDate: { year: 1990 } },
      { birthDate: { date: '1990-03-21' } },
      { birthDate: {} },
      {},
      { birthDate: null },
      d(2000, 1, 5),
    ])
    expect(result.items).toEqual([{ label: 'Capricorn', count: 1 }])
    expect(result.totalDated).toBe(1)
    expect(result.excludedEmpty).toBe(6)
  })

  it('case 15: throws when input is not an array', () => {
    expect(() => computeBirthsByZodiac('bukan array')).toThrow(/is not an array/)
    expect(() => computeBirthsByZodiac(null)).toThrow(/is not an array/)
  })

  it('case 16: throws when an entry is not an object, with index', () => {
    expect(() => computeBirthsByZodiac([d(2000, 1, 1), 'rusak' as unknown as BirthZodiacEntry])).toThrow(
      /entry\[1\].*not an object/,
    )
    expect(() => computeBirthsByZodiac([null as unknown as BirthZodiacEntry])).toThrow(/not an object/)
    expect(() =>
      computeBirthsByZodiac([[] as unknown as BirthZodiacEntry]),
    ).toThrow(/not an object/)
  })

  it('case 17: throws when birthDate is not an object', () => {
    expect(() =>
      computeBirthsByZodiac([
        { birthDate: '1990-03-21' } as unknown as BirthZodiacEntry,
      ]),
    ).toThrow(/birthDate: not an object/)
  })

  it('case 18: throws on month 0 and month 13', () => {
    expect(() => computeBirthsByZodiac([d(2000, 0, 10)])).toThrow(/month/)
    expect(() => computeBirthsByZodiac([d(2000, 13, 10)])).toThrow(/month/)
  })

  it('case 19: throws on day 32 January and day 31 April, 30 April valid', () => {
    expect(() => computeBirthsByZodiac([d(2000, 1, 32)])).toThrow(/day/)
    expect(() => computeBirthsByZodiac([d(2000, 4, 31)])).toThrow(/day/)
    expect(() => computeBirthsByZodiac([d(2000, 4, 30)])).not.toThrow()
    expect(() => computeBirthsByZodiac([d(2000, 2, 30)])).toThrow(/day/)
  })

  it('case 20: throws when birthDate.date is not a string', () => {
    expect(() =>
      computeBirthsByZodiac([
        { birthDate: { date: 19900321, year: 1990, month: 3, day: 21 } } as unknown as BirthZodiacEntry,
      ]),
    ).toThrow(/date: not a string/)
  })

  it('case 21: label comes out in canonical Title Case, not lowercase', () => {
    const result = computeBirthsByZodiac([d(1990, 3, 25)])
    expect(result.items[0]?.label).toBe('Aries')
    expect(result.items[0]?.label).not.toBe('aries')
  })

  it('case 22: fractional field treated as a malformed payload and throws', () => {
    expect(() => computeBirthsByZodiac([d(2000, 3.5, 21)])).toThrow(/month.*not an integer/)
    expect(() => computeBirthsByZodiac([d(2000, 3, 21.5)])).toThrow(/day.*not an integer/)
  })
})
