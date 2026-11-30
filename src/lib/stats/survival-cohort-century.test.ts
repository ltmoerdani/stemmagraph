import { describe, expect, it } from 'vitest'

import { computeSurvivalCohortCentury, type SurvivalCohortMember } from './survival-cohort-century'

function member(birthDate: string, deathDate: string | null): SurvivalCohortMember {
  return { birthDate, deathDate }
}

describe('computeSurvivalCohortCentury', () => {
  it('case 1: empty input yields an empty array', () => {
    expect(computeSurvivalCohortCentury([])).toEqual([])
  })

  it('case 2: a single 1800s cohort mixing deceased and living', () => {
    const members = [
      member('1850-05-10', '1880-05-10'), // umur 30
      member('1855-01-01', '1900-06-01'), // umur 45
      member('1860-03-03', null), // hidup
    ]
    const result = computeSurvivalCohortCentury(members)
    expect(result).toHaveLength(1)
    expect(result[0].century).toBe('1800s')
    expect(result[0].cohortSize).toBe(3)
    expect(result[0].survivorsAtAges.map(p => p.age)).toEqual([0, 10, 20, 30, 40])
    expect(result[0].survivorsAtAges[0]).toEqual({ age: 0, aliveCount: 3, survivalFraction: 1 })
    expect(result[0].survivorsAtAges[3]).toEqual({ age: 30, aliveCount: 3, survivalFraction: 1 })
    expect(result[0].survivorsAtAges[4]).toEqual({ age: 40, aliveCount: 2, survivalFraction: 0.67 })
  })

  it('case 3: two cohorts from different centuries stay ASC despite reversed input', () => {
    const members = [
      member('1820-06-15', '1850-06-15'), // 1800s, umur 30
      member('1750-01-01', '1800-01-01'), // 1700s, umur 50
    ]
    const result = computeSurvivalCohortCentury(members)
    expect(result.map(c => c.century)).toEqual(['1700s', '1800s'])
    expect(result[0].cohortSize).toBe(1)
    expect(result[0].survivorsAtAges.map(p => p.age)).toEqual([0, 10, 20, 30, 40, 50])
    expect(result[1].cohortSize).toBe(1)
    expect(result[1].survivorsAtAges.map(p => p.age)).toEqual([0, 10, 20, 30])
  })

  it('case 4: century boundary 1899 vs 1900 vs 2000', () => {
    const members = [
      member('1899-12-31', null),
      member('1900-01-01', null),
      member('2000-01-01', null),
    ]
    const result = computeSurvivalCohortCentury(members)
    expect(result.map(c => c.century)).toEqual(['1800s', '1900s', '2000s'])
    expect(result.map(c => c.cohortSize)).toEqual([1, 1, 1])
    for (const cohort of result) {
      expect(cohort.survivorsAtAges).toEqual([{ age: 0, aliveCount: 1, survivalFraction: 1 }])
    }
  })

  it('case 5: deaths before birthDate discarded from the cohort', () => {
    const members = [
      member('1900-05-05', '1899-01-01'), // discarded
      member('1901-01-01', null),
    ]
    const result = computeSurvivalCohortCentury(members)
    expect(result).toHaveLength(1)
    expect(result[0].century).toBe('1900s')
    expect(result[0].cohortSize).toBe(1)
    expect(result[0].survivorsAtAges[0]).toEqual({ age: 0, aliveCount: 1, survivalFraction: 1 })
  })

  it('case 6: a wrong format throws an Error without silent filtering', () => {
    expect(() => computeSurvivalCohortCentury([member('1900/01/01', null)])).toThrowError(
      /Invalid birthDate format/,
    )
    expect(() => computeSurvivalCohortCentury([member('1900-01-01', 'not-a-date')])).toThrowError(
      /Invalid deathDate format/,
    )
    expect(() => computeSurvivalCohortCentury([member('1900-1-1', null)])).toThrowError(
      /Invalid birthDate format/,
    )
  })

  it('case 7: 2000-02-29 leap day valid', () => {
    const result = computeSurvivalCohortCentury([member('2000-02-29', null)])
    expect(result).toHaveLength(1)
    expect(result[0].century).toBe('2000s')
    expect(result[0].cohortSize).toBe(1)
    expect(result[0].survivorsAtAges[0]).toEqual({ age: 0, aliveCount: 1, survivalFraction: 1 })
  })

  it('case 8: 1900-02-29 throws an Error, not a leap year', () => {
    expect(() => computeSurvivalCohortCentury([member('1900-02-29', null)])).toThrowError(
      /Invalid calendar birthDate/,
    )
  })

  it('case 9: living members counted as surviving at every grid point (right censored)', () => {
    const members = [
      member('1800-01-01', '1890-01-01'), // umur 90, memperpanjang grid
      member('1805-06-01', null), // hidup
    ]
    const result = computeSurvivalCohortCentury(members)
    expect(result).toHaveLength(1)
    expect(result[0].century).toBe('1800s')
    expect(result[0].cohortSize).toBe(2)
    expect(result[0].survivorsAtAges.map(p => p.age)).toEqual([
      0, 10, 20, 30, 40, 50, 60, 70, 80, 90,
    ])
    for (const point of result[0].survivorsAtAges) {
      expect(point.aliveCount).toBe(2)
      expect(point.survivalFraction).toBe(1)
    }
  })

  it('case 10: anniversary boundary, a birthday not yet reached does not advance', () => {
    const members = [
      member('1850-06-15', '1860-06-14'), // 9, the 10th birthday not yet reached
      member('1851-03-01', '1861-03-01'), // 10, exactly on the 10th birthday
    ]
    const result = computeSurvivalCohortCentury(members)
    expect(result).toHaveLength(1)
    expect(result[0].cohortSize).toBe(2)
    expect(result[0].survivorsAtAges[1]).toEqual({ age: 10, aliveCount: 1, survivalFraction: 0.5 })
  })

  it('case 11: age grid ASC in steps of 10 up to the cohort maximum', () => {
    const members = [
      member('1800-01-01', '1823-01-01'), // 23
      member('1801-01-01', '1848-02-01'), // 47
      member('1802-01-01', '1883-01-01'), // 81
    ]
    const result = computeSurvivalCohortCentury(members)
    expect(result).toHaveLength(1)
    const ages = result[0].survivorsAtAges.map(p => p.age)
    expect(ages).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80])
    for (let i = 1; i < ages.length; i += 1) {
      expect(ages[i] - ages[i - 1]).toBe(10)
    }
    expect(result[0].survivorsAtAges.map(p => p.aliveCount)).toEqual([3, 3, 3, 2, 2, 1, 1, 1, 1])
  })

  it('case 12: shuffled input order yields identical output', () => {
    const members = [
      member('1890-04-04', '1950-04-04'),
      member('1920-08-09', '2001-08-09'),
      member('1955-02-02', null),
      member('1930-07-07', '1999-01-01'),
      member('1885-12-12', '1970-12-12'),
    ]
    const shuffled = [
      member('1930-07-07', '1999-01-01'),
      member('1885-12-12', '1970-12-12'),
      member('1955-02-02', null),
      member('1890-04-04', '1950-04-04'),
      member('1920-08-09', '2001-08-09'),
    ]
    expect(computeSurvivalCohortCentury(shuffled)).toEqual(computeSurvivalCohortCentury(members))
  })

  it('case 13: survivalFraction rounded to 2 decimals', () => {
    const members = [
      member('1800-01-01', '1815-01-01'), // 15
      member('1800-01-01', '1845-06-01'), // 45
      member('1800-03-01', '1850-03-01'), // 50
    ]
    const result = computeSurvivalCohortCentury(members)
    expect(result).toHaveLength(1)
    expect(result[0].survivorsAtAges[3]).toEqual({ age: 30, aliveCount: 2, survivalFraction: 0.67 })
    expect(result[0].survivorsAtAges[4]).toEqual({ age: 40, aliveCount: 2, survivalFraction: 0.67 })
    expect(result[0].survivorsAtAges[5]).toEqual({ age: 50, aliveCount: 1, survivalFraction: 0.33 })
  })

  it('case 14: an empty cohort is absent from the output', () => {
    // Every member was discarded so no cohort remains.
    expect(computeSurvivalCohortCentury([member('1900-05-05', '1899-01-01')])).toEqual([])
    // A century without members does not appear between the two existing cohorts.
    const result = computeSurvivalCohortCentury([
      member('1850-01-01', '1860-01-01'),
      member('2050-01-01', null),
    ])
    expect(result.map(c => c.century)).toEqual(['1800s', '2000s'])
    expect(result.map(c => c.century)).not.toContain('1900s')
  })

  it('case 15: a death exactly on the birth day still counts, age 0, grid of one point', () => {
    const result = computeSurvivalCohortCentury([member('1900-05-05', '1900-05-05')])
    expect(result).toHaveLength(1)
    expect(result[0].century).toBe('1900s')
    expect(result[0].cohortSize).toBe(1)
    expect(result[0].survivorsAtAges).toEqual([{ age: 0, aliveCount: 1, survivalFraction: 1 }])
  })
})
