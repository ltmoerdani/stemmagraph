import { describe, expect, it } from 'vitest'

import { computeOldestLiving, type OldestLivingMember } from './oldest-living'

const NOW = new Date(Date.UTC(2026, 9, 19))

function m(id: string, birthDate: string | null, isAlive = true): OldestLivingMember {
  return { id, birthDate, isAlive }
}

describe('computeOldestLiving', () => {
  it('1. empty array yields an empty array', () => {
    expect(computeOldestLiving([], 10, NOW)).toEqual([])
  })

  it('2. all members deceased yields an empty array', () => {
    const members = [m('a', '1930-01-01', false), m('b', '1935-06-15', false)]
    expect(computeOldestLiving(members, 10, NOW)).toEqual([])
  })

  it('3. birthDate null excluded from the candidates', () => {
    const members = [m('a', null), m('b', '1940-03-10')]
    expect(computeOldestLiving(members, 10, NOW)).toEqual([{ id: 'b', ageYears: 86 }])
  })

  it('4. invalid birthDate excluded (calendar and format)', () => {
    const members = [
      m('a', '1930-02-30'),
      m('b', '1930-13-01'),
      m('c', '1930/01/02'),
      m('d', '30-01-1930'),
      m('e', '1940-03-10'),
    ]
    expect(computeOldestLiving(members, 10, NOW)).toEqual([{ id: 'e', ageYears: 86 }])
  })

  it('5. exact age on the birthday enters the new age', () => {
    const members = [m('a', '1950-10-19')]
    expect(computeOldestLiving(members, 10, NOW)).toEqual([{ id: 'a', ageYears: 76 }])
  })

  it('6. a birthday not yet reached subtracts one year', () => {
    const members = [m('a', '1950-10-20')]
    expect(computeOldestLiving(members, 10, NOW)).toEqual([{ id: 'a', ageYears: 75 }])
  })

  it('7. leap day birth on 29 Feb counted anniversary-aware', () => {
    const members = [m('a', '1928-02-29')]
    expect(computeOldestLiving(members, 10, NOW)).toEqual([{ id: 'a', ageYears: 98 }])
    const beforeLeapDay = new Date(Date.UTC(2025, 1, 28))
    expect(computeOldestLiving(members, 10, beforeLeapDay)).toEqual([{ id: 'a', ageYears: 96 }])
  })

  it('8. result order by ageYears DESC', () => {
    const members = [m('a', '1936-05-01'), m('b', '1946-05-01'), m('c', '1926-05-01')]
    const result = computeOldestLiving(members, 10, NOW)
    expect(result.map((r) => r.id)).toEqual(['c', 'a', 'b'])
    expect(result.map((r) => r.ageYears)).toEqual([100, 90, 80])
  })

  it('9. age ties broken by birthDate ASC (the earlier-born counts as older)', () => {
    const members = [m('x', '1946-05-01'), m('y', '1946-03-10')]
    expect(computeOldestLiving(members, 10, NOW).map((r) => r.id)).toEqual(['y', 'x'])
  })

  it('10. a full tie broken by lexicographic id ASC', () => {
    const members = [m('b', '1946-05-01'), m('a', '1946-05-01')]
    expect(computeOldestLiving(members, 10, NOW).map((r) => r.id)).toEqual(['a', 'b'])
  })

  it('11. topN default 10 cuts 12 candidates', () => {
    const members = Array.from({ length: 12 }, (_, i) =>
      m(`p${String(i + 1).padStart(2, '0')}`, `${1936 - i}-05-01`),
    )
    const result = computeOldestLiving(members, undefined, NOW)
    expect(result).toHaveLength(10)
    expect(result[0]).toEqual({ id: 'p12', ageYears: 101 })
    expect(result[9]).toEqual({ id: 'p03', ageYears: 92 })
  })

  it('12. topN 0 and negative yield an empty array', () => {
    const members = [m('a', '1940-03-10')]
    expect(computeOldestLiving(members, 0, NOW)).toEqual([])
    expect(computeOldestLiving(members, -1, NOW)).toEqual([])
    expect(computeOldestLiving(members, -5, NOW)).toEqual([])
  })

  it('13. topN 1 takes only the oldest', () => {
    const members = [m('a', '1936-05-01'), m('b', '1926-05-01'), m('c', '1946-05-01')]
    expect(computeOldestLiving(members, 1, NOW)).toEqual([{ id: 'b', ageYears: 100 }])
  })
})
