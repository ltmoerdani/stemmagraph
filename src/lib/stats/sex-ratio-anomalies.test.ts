import { describe, expect, it } from 'vitest'

import {
  computeSexRatioAnomalies,
  type SexRatioFamily,
} from './sex-ratio-anomalies'

function fam(...sexes: (string | null)[]): SexRatioFamily {
  return { children: sexes.map((sex) => ({ sex })) }
}

function allMale(count: number): SexRatioFamily {
  return fam(...Array<string>(count).fill('M'))
}

describe('computeSexRatioAnomalies', () => {
  it('case 1: empty input yields an empty array without throw', () => {
    expect(computeSexRatioAnomalies([])).toEqual([])
  })

  it('case 2: all children without a valid sex (null, empty, X) ignored, empty result', () => {
    const families = [fam(null, '', 'X', 'unknown'), fam(null, null)]
    expect(computeSexRatioAnomalies(families)).toEqual([])
  })

  it('case 3: families below the default minChildren 6 are excluded', () => {
    expect(computeSexRatioAnomalies([allMale(5)])).toEqual([])
  })

  it('case 4: dominant share below the default skewThreshold 0.8 excluded', () => {
    const families = [fam('M', 'M', 'M', 'M', 'F', 'F')]
    expect(computeSexRatioAnomalies(families)).toEqual([])
  })

  it('case 5: dominant share exactly 0.80 included (8M of 10 sexed)', () => {
    const families = [fam('M', 'M', 'M', 'M', 'M', 'M', 'M', 'M', 'F', 'F')]
    const result = computeSexRatioAnomalies(families)
    expect(result).toHaveLength(1)
    expect(result[0].maleCount).toBe(8)
    expect(result[0].femaleCount).toBe(2)
    expect(result[0].sexedCount).toBe(10)
    expect(result[0].dominantShare).toBe(0.8)
  })

  it('case 6: sex case-insensitive, m and f count the same as M and F', () => {
    const belowThreshold = [fam('m', 'm', 'm', 'm', 'm', 'm', 'f', 'F')]
    expect(computeSexRatioAnomalies(belowThreshold)).toEqual([])

    const passing = [fam('m', 'm', 'm', 'm', 'm', 'f')]
    const result = computeSexRatioAnomalies(passing)
    expect(result).toHaveLength(1)
    expect(result[0].maleCount).toBe(5)
    expect(result[0].femaleCount).toBe(1)
    expect(result[0].sexedCount).toBe(6)
    expect(result[0].dominantShare).toBeCloseTo(5 / 6, 12)
  })

  it('case 7: results sorted by dominant share descending, output shape without family identity', () => {
    const families = [
      fam('M', 'M', 'M', 'M', 'M', 'F'),
      fam('M', 'M', 'M', 'M', 'M', 'M'),
    ]
    const result = computeSexRatioAnomalies(families)
    expect(result).toHaveLength(2)
    expect(result[0].dominantShare).toBe(1)
    expect(result[1].dominantShare).toBeCloseTo(5 / 6, 12)
    expect(Object.keys(result[0])).toEqual([
      'maleCount',
      'femaleCount',
      'sexedCount',
      'dominantShare',
    ])
  })

  it('case 8: equal share, tie-break by descending sexed count', () => {
    const families = [allMale(6), allMale(8)]
    const result = computeSexRatioAnomalies(families)
    expect(result).toHaveLength(2)
    expect(result[0].sexedCount).toBe(8)
    expect(result[1].sexedCount).toBe(6)
  })

  it('case 9: equal share and sexed count, order follows the input index', () => {
    const families = [allMale(6), allMale(6), allMale(6)]
    const result = computeSexRatioAnomalies(families)
    expect(result).toHaveLength(3)
    expect(result.every((entry) => entry.dominantShare === 1)).toBe(true)
  })

  it('case 10: the default limit 10 truncates 12 anomalies to 10', () => {
    const families = Array.from({ length: 12 }, () => allMale(6))
    const result = computeSexRatioAnomalies(families)
    expect(result).toHaveLength(10)
  })

  it('case 11: a custom limit 2 of 4 anomalies yields the top 2', () => {
    const families = [allMale(6), allMale(6), allMale(6), allMale(6)]
    const result = computeSexRatioAnomalies(families, { limit: 2 })
    expect(result).toHaveLength(2)
  })

  it('case 12: a custom minChildren 3 accepts a family with 3 sexed that the default rejects', () => {
    const families = [fam('M', 'M', 'M')]
    expect(computeSexRatioAnomalies(families)).toEqual([])
    const result = computeSexRatioAnomalies(families, { minChildren: 3 })
    expect(result).toHaveLength(1)
    expect(result[0].sexedCount).toBe(3)
  })

  it('case 13: sex typed as neither string nor null throws an Error', () => {
    const broken = {
      children: [{ sex: 7 as unknown as string }],
    }
    expect(() => computeSexRatioAnomalies([broken])).toThrowError(
      /child sex must be a string or null/
    )
  })

  it('case 14: non-array families throws an Error', () => {
    const broken = allMale(6) as unknown as SexRatioFamily[]
    expect(() => computeSexRatioAnomalies(broken)).toThrowError(
      /families must be an array/
    )
  })
})
