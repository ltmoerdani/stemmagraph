import { describe, expect, it } from 'vitest'

import { computeSurvivalCurve, SURVIVAL_AGES, type SurvivalMember } from './survival-curve'

function member(birthDate: string, deathDate: string | null): SurvivalMember {
  return { birthDate, deathDate }
}

describe('computeSurvivalCurve', () => {
  it('case 1: empty input yields an empty array', () => {
    expect(computeSurvivalCurve([])).toEqual([])
  })

  it('case 2: one basic cohort mixing deceased and living', () => {
    const members = [
      member('1970-05-10', '2000-05-10'), // umur 30
      member('1975-01-01', null), // hidup
      member('1972-03-03', '2010-03-04'), // umur 38
    ]
    const result = computeSurvivalCurve(members)
    expect(result).toHaveLength(1)
    expect(result[0].decade).toBe('1970s')
    expect(result[0].cohortSize).toBe(3)
    expect(result[0].survivorsAtAges).toHaveLength(11)
    expect(result[0].survivorsAtAges[0]).toEqual({ age: 0, aliveCount: 3, survivalFraction: 1 })
    expect(result[0].survivorsAtAges[3]).toEqual({ age: 30, aliveCount: 3, survivalFraction: 1 })
    expect(result[0].survivorsAtAges[4]).toEqual({ age: 40, aliveCount: 1, survivalFraction: 0.33 })
    expect(result[0].survivorsAtAges[10]).toEqual({ age: 100, aliveCount: 1, survivalFraction: 0.33 })
  })

  it('case 3: births across decades enter separate decade cohorts sorted ASC', () => {
    const members = [
      member('1963-08-09', null),
      member('1955-04-04', null),
    ]
    const result = computeSurvivalCurve(members)
    expect(result.map(cohort => cohort.decade)).toEqual(['1950s', '1960s'])
    expect(result[0].cohortSize).toBe(1)
    expect(result[1].cohortSize).toBe(1)
  })

  it('case 4: dying young survives at age 0 but not at high ages', () => {
    const result = computeSurvivalCurve([member('1980-01-01', '1985-06-15')])
    expect(result[0].survivorsAtAges[0].survivalFraction).toBe(1)
    expect(result[0].survivorsAtAges[1].survivalFraction).toBe(0)
    expect(result[0].survivorsAtAges[1].aliveCount).toBe(0)
    expect(result[0].survivorsAtAges[10].survivalFraction).toBe(0)
  })

  it('case 5: living members counted as surviving at every point (right censored)', () => {
    const result = computeSurvivalCurve([member('1961-11-30', null)])
    for (const point of result[0].survivorsAtAges) {
      expect(point.aliveCount).toBe(1)
      expect(point.survivalFraction).toBe(1)
    }
  })

  it('case 6: birthday boundary, the exact day advances, a day before does not', () => {
    const onBirthday = computeSurvivalCurve([member('1960-07-20', '1970-07-20')])
    expect(onBirthday[0].survivorsAtAges[1]).toEqual({ age: 10, aliveCount: 1, survivalFraction: 1 })
    expect(onBirthday[0].survivorsAtAges[2]).toEqual({ age: 20, aliveCount: 0, survivalFraction: 0 })

    const dayBefore = computeSurvivalCurve([member('1960-07-20', '1970-07-19')])
    expect(dayBefore[0].survivorsAtAges[1]).toEqual({ age: 10, aliveCount: 0, survivalFraction: 0 })
  })

  it('case 7: deathDate before birthDate discarded from the cohort', () => {
    const onlyInvalid = computeSurvivalCurve([member('1970-01-10', '1970-01-05')])
    expect(onlyInvalid).toEqual([])

    const mixed = computeSurvivalCurve([
      member('1970-01-10', '1970-01-05'),
      member('1970-06-01', null),
    ])
    expect(mixed).toHaveLength(1)
    expect(mixed[0].cohortSize).toBe(1)
  })

  it('case 8: an invalid calendar date throws an Error', () => {
    expect(() => computeSurvivalCurve([member('1990-02-30', null)])).toThrow(Error)
    expect(() => computeSurvivalCurve([member('2001-04-31', null)])).toThrow(Error)
  })

  it('case 9: a wrong format throws an Error', () => {
    expect(() => computeSurvivalCurve([member('20/03/1990', null)])).toThrow(Error)
    expect(() => computeSurvivalCurve([member('1990-3-5', null)])).toThrow(Error)
    expect(() => computeSurvivalCurve([member('1990-01-01', '2000.05.05')])).toThrow(Error)
  })

  it('case 10: fraction at age 0 = 1 and non-increasing across the whole grid', () => {
    const result = computeSurvivalCurve([
      member('1940-01-01', '1945-06-01'), // umur 5
      member('1942-05-05', '1997-05-05'), // umur 55
      member('1944-12-24', null),
    ])
    const fractions = result[0].survivorsAtAges.map(point => point.survivalFraction)
    expect(fractions[0]).toBe(1)
    for (let i = 1; i < fractions.length; i += 1) {
      expect(fractions[i]).toBeLessThanOrEqual(fractions[i - 1])
    }
  })

  it('case 11: two calls with different input order yield identical results (determinism)', () => {
    const members = [
      member('1971-02-03', '1999-02-02'),
      member('1976-06-08', null),
      member('1979-09-09', '2060-09-09'),
      member('1973-12-31', null),
    ]
    const first = computeSurvivalCurve(members)
    const second = computeSurvivalCurve([...members].reverse())
    expect(first).toEqual(second)
  })

  it('case 12: single cohort with one member, living fraction 1 at every point, deceased at 45 is zero from 50', () => {
    const alive = computeSurvivalCurve([member('1980-02-02', null)])
    expect(alive[0].cohortSize).toBe(1)
    expect(alive[0].survivorsAtAges.every(point => point.survivalFraction === 1)).toBe(true)

    const died45 = computeSurvivalCurve([member('1980-02-02', '2025-02-02')])
    expect(died45[0].survivorsAtAges[4].survivalFraction).toBe(1)
    expect(died45[0].survivorsAtAges[5].survivalFraction).toBe(0)
  })

  it('case 13: cohortDecade false merges every decade into one all cohort', () => {
    const result = computeSurvivalCurve(
      [member('1955-04-04', null), member('1963-08-09', '2003-08-10')],
      { cohortDecade: false },
    )
    expect(result).toHaveLength(1)
    expect(result[0].decade).toBe('all')
    expect(result[0].cohortSize).toBe(2)
  })

  it('age grid fixed at 11 points from 0 to 100 in steps of 10', () => {
    expect(SURVIVAL_AGES).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
  })
})
