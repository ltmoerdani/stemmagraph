/**
 * Dedicated test v299: computeAgeAtDeathBands
 * (src/lib/stats/age-at-death.ts). Test-only, pure: no DB,
 * no network, no system clock so it is fully deterministic.
 * Cases follow contract v299: boundaries 9/10 and 79/80, age
 * negative, malformed dates, isAlive ignored, order determinism,
 * distribution, consistency of counted vs band totals.
 */

import { describe, expect, it } from 'vitest'
import {
  AGE_AT_DEATH_BAND_KEYS,
  computeAgeAtDeathBands,
  type AgeAtDeathMember,
} from './age-at-death'

function deceased(birthDate: string, deathDate: string | null): AgeAtDeathMember {
  return { birthDate, deathDate, isAlive: false }
}

function alive(): AgeAtDeathMember {
  return { birthDate: '1980-01-01', deathDate: null, isAlive: true }
}

describe('computeAgeAtDeathBands', () => {
  it('case 1: empty array returns null', () => {
    expect(computeAgeAtDeathBands([])).toBeNull()
  })

  it('case 2: all living members ignored, every result zero', () => {
    const result = computeAgeAtDeathBands([alive(), alive(), alive()])
    expect(result).not.toBeNull()
    expect(result?.counted).toBe(0)
    expect(result?.skippedMissing).toBe(0)
    expect(result?.skippedPartial).toBe(0)
    expect(Object.values(result?.bands ?? {})).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0])
  })

  it('case 3: age boundary 9 lands in band 0-9 and 10 lands in 10-19', () => {
    const result = computeAgeAtDeathBands([
      deceased('2000-01-01', '2009-01-01'),
      deceased('2000-01-01', '2010-01-01'),
    ])
    expect(result?.bands['0-9']).toBe(1)
    expect(result?.bands['10-19']).toBe(1)
    expect(result?.counted).toBe(2)
  })

  it('case 4: age boundary 79 lands in band 70-79 and 80 lands in 80+', () => {
    const result = computeAgeAtDeathBands([
      deceased('1940-06-15', '2020-06-14'),
      deceased('1940-06-15', '2020-06-15'),
    ])
    expect(result?.bands['70-79']).toBe(1)
    expect(result?.bands['80+']).toBe(1)
    expect(result?.counted).toBe(2)
  })

  it('case 5: negative age (death before birth) goes to skippedPartial', () => {
    const result = computeAgeAtDeathBands([deceased('1990-05-10', '1989-01-01')])
    expect(result?.counted).toBe(0)
    expect(result?.skippedPartial).toBe(1)
    expect(result?.skippedMissing).toBe(0)
  })

  it('case 6: malformed birthDate goes to skippedMissing', () => {
    const result = computeAgeAtDeathBands([deceased('01-01-1990', '2020-01-01')])
    expect(result?.counted).toBe(0)
    expect(result?.skippedMissing).toBe(1)
    expect(result?.skippedPartial).toBe(0)
  })

  it('case 7: malformed deathDate goes to skippedMissing', () => {
    const result = computeAgeAtDeathBands([deceased('1990-01-01', 'bukan-tanggal')])
    expect(result?.counted).toBe(0)
    expect(result?.skippedMissing).toBe(1)
  })

  it('case 8: invalid calendar dates (31 April and 29 Feb non leap) go to skippedMissing', () => {
    const result = computeAgeAtDeathBands([
      deceased('1990-04-31', '2020-01-01'),
      deceased('1990-01-01', '2021-02-29'),
    ])
    expect(result?.counted).toBe(0)
    expect(result?.skippedMissing).toBe(2)
  })

  it('case 9: isAlive true ignored even with both dates complete', () => {
    const result = computeAgeAtDeathBands([
      { ...deceased('1950-01-01', '2020-01-01'), isAlive: true },
    ])
    expect(result?.counted).toBe(0)
    expect(result?.skippedMissing).toBe(0)
    expect(result?.skippedPartial).toBe(0)
  })

  it('case 10: deterministic with respect to input order', () => {
    const a = deceased('1930-03-03', '2015-07-07')
    const b = deceased('1925-08-08', '2001-02-02')
    const c = deceased('1940-12-12', '2022-11-11')
    expect(computeAgeAtDeathBands([a, b, c])).toEqual(
      computeAgeAtDeathBands([c, a, b]),
    )
  })

  it('case 11: distribution of many members across bands', () => {
    const result = computeAgeAtDeathBands([
      deceased('2020-01-01', '2023-01-01'),
      deceased('2005-01-01', '2015-01-01'),
      deceased('1990-01-01', '2021-01-01'),
      deceased('1980-01-01', '2018-01-01'),
      deceased('1970-01-01', '2016-01-01'),
      deceased('1960-01-01', '2014-01-01'),
      deceased('1950-01-01', '2012-01-01'),
      deceased('1940-01-01', '2010-01-01'),
      deceased('1930-01-01', '2008-01-01'),
      deceased('1900-01-01', '1985-01-01'),
      alive(),
      deceased('1990-01-01', null),
    ])
    expect(result?.bands['0-9']).toBe(1)
    expect(result?.bands['10-19']).toBe(1)
    expect(result?.bands['20-29']).toBe(0)
    expect(result?.bands['30-39']).toBe(2)
    expect(result?.bands['40-49']).toBe(1)
    expect(result?.bands['50-59']).toBe(1)
    expect(result?.bands['60-69']).toBe(1)
    expect(result?.bands['70-79']).toBe(2)
    expect(result?.bands['80+']).toBe(1)
    expect(result?.counted).toBe(10)
    expect(result?.skippedMissing).toBe(1)
    expect(result?.skippedPartial).toBe(0)
  })

  it('case 12: counted consistent with the sum of all band values', () => {
    const result = computeAgeAtDeathBands([
      deceased('1930-03-03', '2015-07-07'),
      deceased('1925-08-08', '2001-02-02'),
      deceased('1940-12-12', '2022-11-11'),
      deceased('1990-04-31', '2020-01-01'),
      deceased('1991-01-01', '1988-01-01'),
      alive(),
    ])
    expect(result).not.toBeNull()
    const bandSum = Object.values(result?.bands ?? {}).reduce((x, y) => x + y, 0)
    expect(bandSum).toBe(result?.counted)
    expect(result?.counted).toBe(3)
    expect(result?.skippedMissing).toBe(1)
    expect(result?.skippedPartial).toBe(1)
  })

  it('case 13: 29 February leap day valid and age 0 still counted', () => {
    const result = computeAgeAtDeathBands([
      deceased('2000-02-29', '2000-03-01'),
      deceased('2023-05-05', '2023-05-05'),
    ])
    expect(result?.bands['0-9']).toBe(2)
    expect(result?.counted).toBe(2)
  })

  it('case 14: band keys complete and ordered per contract', () => {
    const result = computeAgeAtDeathBands([deceased('1900-01-01', '1999-12-31')])
    expect(Object.keys(result?.bands ?? {})).toEqual([...AGE_AT_DEATH_BAND_KEYS])
  })
})
