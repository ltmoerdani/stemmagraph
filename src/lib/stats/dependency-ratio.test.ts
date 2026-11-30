/**
 * Dedicated test v278: computeDependencyRatio (src/lib/stats/dependency-ratio.ts).
 * Test-only, pure: no DB, no network. All cases use a fixed now
 * injected (2026-06-15 UTC) so the result is fully deterministic.
 * Boundary consistent with age-groups.test.ts v269: 14 and 65 count as dependents,
 * 15 and 64 count as working-age.
 */

import { describe, expect, it } from 'vitest'
import {
  AGE_GROUPS_PBB,
  computeAgeGroupsPBB,
  type AgeGroupsMember,
} from './age-groups'
import { computeDependencyRatio } from './dependency-ratio'

const NOW = new Date('2026-06-15T00:00:00Z')

function member(birthDate: string, isAlive = true): AgeGroupsMember {
  return { birthDate, isAlive }
}

const ratio = (members: AgeGroupsMember[], now: Date = NOW) => computeDependencyRatio(members, now)

/* Four reference members: 2 dependents (age 14 and 65) and 2 working-age (age 15 and 64). */
const BALANCED = [
  member('2011-06-16'), // umur 14, beban
  member('2011-06-15'), // umur 15, working-age
  member('1962-06-15'), // umur 64, working-age
  member('1961-06-14'), // umur 65, beban
]

describe('computeDependencyRatio (v278 phase i)', () => {
  it('empty tree: null, not 0', () => {
    expect(ratio([])).toBeNull()
  })

  it('no working-age people: only dependents, null not a number', () => {
    expect(ratio([member('2011-06-16'), member('1961-06-14')])).toBeNull()
    expect(ratio([member('2011-06-16')])).toBeNull()
    expect(ratio([member('1961-06-14')])).toBeNull()
  })

  it('only infants: dependents without working-age, null', () => {
    expect(ratio([member('2026-06-10'), member('2026-06-11')])).toBeNull()
  })

  it('balanced ratio: 2 dependents and 2 working-age give exactly 100.0', () => {
    expect(ratio(BALANCED)).toBe(100.0)
  })

  it('boundary 14/15 consistent with v269: age 14 dependent, age 15 working-age', () => {
    expect(ratio([member('2011-06-16'), member('2011-06-15')])).toBe(100.0)
  })

  it('boundary 64/65 consistent with v269: age 64 working-age, age 65 dependent', () => {
    expect(ratio([member('1962-06-15'), member('1961-06-14')])).toBe(100.0)
  })

  it('1-decimal rounding, whole number: 1 working-age, 2 dependents = 200.0', () => {
    expect(ratio([member('2011-06-16'), member('1961-06-14'), member('2011-06-15')])).toBe(200.0)
  })

  it('1-decimal rounding, fractional: 7 dependents, 3 working-age = 233.3', () => {
    const dependents = [
      member('2015-06-15'), // age 11
      member('2014-06-16'), // age 11
      member('2013-06-15'), // age 13
      member('1960-06-15'), // age 66
      member('1960-06-16'), // age 65
      member('1959-06-15'), // age 67
      member('1961-06-14'), // age 65
    ]
    const workers = [
      member('1990-01-01'),
      member('1990-01-02'),
      member('1990-01-03'),
    ]
    expect(ratio([...dependents, ...workers])).toBe(233.3)
  })

  it('zero burden: 2 working-age without dependents = 0.0, not null', () => {
    expect(ratio([member('1990-01-01'), member('1990-01-02')])).toBe(0.0)
  })

  it('deceased ignored: neither numerator nor denominator', () => {
    expect(ratio([member('1980-01-01', false), member('2011-06-15')])).toBe(0.0)
    expect(ratio([member('1961-06-14', false), member('2011-06-15'), member('2011-06-16')])).toBe(100.0)
  })

  it('malformed birthDate ignored: parse failure drops out of every group', () => {
    expect(ratio([member('not-a-date'), member('2011-06-15')])).toBe(0.0)
    expect(ratio([member('2023-02-29'), member('2011-06-15'), member('2011-06-16')])).toBe(100.0)
  })

  it('future birth ignored: falls out of every group', () => {
    expect(ratio([member('2027-01-01'), member('2011-06-15'), member('1962-06-15')])).toBe(0.0)
  })

  it('input order does not change the result', () => {
    expect(ratio([...BALANCED])).toBe(ratio([...BALANCED].reverse()))
  })

  it('calling with one argument is valid: now defaults to the system clock', () => {
    const r = computeDependencyRatio([{ birthDate: '1990-01-01', isAlive: true }])
    expect(r === null || typeof r === 'number').toBe(true)
  })

  it('reference module anti-regression: AGE_GROUPS_PBB and the computeAgeGroupsPBB baseline intact', () => {
    expect(AGE_GROUPS_PBB.length).toBe(3)
    expect(computeAgeGroupsPBB([], NOW)).toEqual({
      'children-0-14': 0,
      'adults-15-64': 0,
      'seniors-65+': 0,
    })
  })
})
