/**
 * Dedicated test v269: computeAgeGroupsPBB (src/lib/stats/age-groups.ts).
 * Test-only, pure: no DB, no network. All cases use a fixed now
 * injected (2026-06-15 UTC) so the result is fully deterministic.
 */

import { describe, expect, it } from 'vitest'
import {
  AGE_GROUPS_PBB,
  computeAgeGroupsPBB,
  type AgeGroupKey,
  type AgeGroupsMember,
} from './age-groups'

const NOW = new Date('2026-06-15T00:00:00Z')

function member(birthDate: string, isAlive = true): AgeGroupsMember {
  return { birthDate, isAlive }
}

const groups = (members: AgeGroupsMember[], now: Date = NOW) => computeAgeGroupsPBB(members, now)

function expectEmpty(r: Record<AgeGroupKey, number>) {
  expect(r).toEqual({ 'children-0-14': 0, 'adults-15-64': 0, 'seniors-65+': 0 })
}

describe('computeAgeGroupsPBB (v269 phase i)', () => {
  it('empty array yields all groups zero', () => {
    expectEmpty(groups([]))
  })

  it('group keys are exactly per AGE_GROUPS_PBB', () => {
    expect(Object.keys(groups([])).sort()).toEqual([...AGE_GROUPS_PBB].sort())
  })

  it('isAlive partition: only living counted, no deceased', () => {
    const r = groups([member('1980-01-01', true), member('1980-01-01', false)])
    expect(r).toEqual({ 'children-0-14': 0, 'adults-15-64': 1, 'seniors-65+': 0 })
  })

  it('exact boundary 14/15: age 14 children, age 15 adults', () => {
    const r = groups([member('2011-06-16'), member('2011-06-15')])
    expect(r['children-0-14']).toBe(1)
    expect(r['adults-15-64']).toBe(1)
    expect(r['seniors-65+']).toBe(0)
  })
  it('exact boundary 64/65: age 64 adults, age 65 seniors', () => {
    const r = groups([member('1962-06-15'), member('1961-06-14')])
    expect(r['children-0-14']).toBe(0)
    expect(r['adults-15-64']).toBe(1)
    expect(r['seniors-65+']).toBe(1)
  })

  it('a child aged exactly 10 enters children', () => {
    const r = groups([member('2016-06-15')])
    expect(r['children-0-14']).toBe(1)
    expect(r['adults-15-64']).toBe(0)
  })

  it('valid leap day: born 2024-02-29 parses and enters children', () => {
    const r = groups([member('2024-02-29')])
    expect(r['children-0-14']).toBe(1)
  })

  it('leap-day rejection: birth 2023-02-29 fails to parse, falls out of every group', () => {
    expectEmpty(groups([member('2023-02-29')]))
  })

  it('anniversary rule: birthday not yet reached is one year less, exact day reached', () => {
    const r = groups([member('2011-06-16')])
    expect(r['children-0-14']).toBe(1)
    const r2 = groups([member('2011-06-15')])
    expect(r2['adults-15-64']).toBe(1)
    const r3 = groups([member('2011-06-14')])
    expect(r3['adults-15-64']).toBe(1)
  })

  it('future birth falls out of every group, not children', () => {
    expectEmpty(groups([member('2027-01-01')]))
  })

  it('deceased with a valid birthDate enters no group at all', () => {
    expectEmpty(groups([member('1940-01-01', false)]))
  })

  it('malformed and empty birthDate falls out of every group', () => {
    expectEmpty(
      groups([
        member(''),
        member('   '),
        member('2010-2-5'),
        member('2010-13-01'),
        member('2010-00-10'),
        member('bukan tanggal'),
        member(null as unknown as string),
        member(undefined as unknown as string),
      ]),
    )
  })

  it('determinism: the same injected now yields an identical result', () => {
    const members = [member('2011-06-15'), member('1962-06-15'), member('1961-06-14')]
    expect(groups(members)).toEqual(groups(members))
    expect(groups(members, new Date('2026-06-15T23:59:59Z'))).toEqual(groups(members))
  })

  it('input order invariant: the result does not depend on order', () => {
    const a = [member('2011-06-15'), member('1962-06-15'), member('1961-06-14')]
    const b = [member('1961-06-14'), member('2011-06-15'), member('1962-06-15')]
    expect(groups(a)).toEqual(groups(b))
  })

  it('mixed aggregate: three groups filled at once correctly', () => {
    const r = groups([
      member('2020-01-01'),
      member('1990-03-10'),
      member('1950-07-04'),
      member('1948-11-30'),
      member('1961-06-14'),
      member('2001-06-16'),
    ])
    expect(r).toEqual({ 'children-0-14': 1, 'adults-15-64': 2, 'seniors-65+': 3 })
  })

  it('non-negative invariant: every group value is always >= 0', () => {
    const r = groups([member('2027-01-01'), member(''), member('1980-01-01')])
    for (const key of AGE_GROUPS_PBB) {
      expect(r[key]).toBeGreaterThanOrEqual(0)
    }
  })
})
