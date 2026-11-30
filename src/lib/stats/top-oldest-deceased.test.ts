import { describe, expect, it } from 'vitest'

import { computeTopOldestDeceased, type DeceasedMember } from './top-oldest-deceased'

function m(
  id: string,
  birthDate: string | null,
  deathDate: string | null,
  isAlive = false,
): DeceasedMember {
  return { id, birthDate, deathDate, isAlive }
}

describe('computeTopOldestDeceased', () => {
  it('1. empty array yields an empty array without throw', () => {
    expect(computeTopOldestDeceased([], 10)).toEqual([])
  })

  it('2. one valid deceased entry yields one row of id + ageYears', () => {
    const members = [m('a', '1930-01-01', '2020-01-01')]
    expect(computeTopOldestDeceased(members, 10)).toEqual([{ id: 'a', ageYears: 90 }])
  })

  it('3. ranks ageYears DESC even when the input is shuffled', () => {
    const members = [
      m('a', '1936-05-01', '2016-05-01'),
      m('b', '1946-05-01', '2016-05-01'),
      m('c', '1926-05-01', '2016-05-01'),
    ]
    const result = computeTopOldestDeceased(members, 10)
    expect(result.map((r) => r.id)).toEqual(['c', 'a', 'b'])
    expect(result.map((r) => r.ageYears)).toEqual([90, 80, 70])
  })

  it('4. topN cuts the result', () => {
    const members = [
      m('a', '1936-05-01', '2016-05-01'),
      m('b', '1946-05-01', '2016-05-01'),
      m('c', '1926-05-01', '2016-05-01'),
      m('d', '1956-05-01', '2016-05-01'),
      m('e', '1966-05-01', '2016-05-01'),
    ]
    const result = computeTopOldestDeceased(members, 3)
    expect(result.map((r) => r.id)).toEqual(['c', 'a', 'b'])
  })

  it('5. topN 0 and negative topN yield an empty array', () => {
    const members = [m('a', '1930-01-01', '2020-01-01')]
    expect(computeTopOldestDeceased(members, 0)).toEqual([])
    expect(computeTopOldestDeceased(members, -1)).toEqual([])
  })

  it('6. entries with isAlive true excluded', () => {
    const members = [m('a', '1930-01-01', '2020-01-01', true), m('b', '1935-01-01', '2015-01-01')]
    expect(computeTopOldestDeceased(members, 10)).toEqual([{ id: 'b', ageYears: 80 }])
  })

  it('7. birthDate null and deathDate null excluded', () => {
    const members = [
      m('a', null, '2020-01-01'),
      m('b', '1930-01-01', null),
      m('c', '1940-01-01', '2020-01-01'),
    ]
    expect(computeTopOldestDeceased(members, 10)).toEqual([{ id: 'c', ageYears: 80 }])
  })

  it('8. an invalid format excluded without throw', () => {
    const members = [
      m('a', 'abc', '2020-01-01'),
      m('b', '1930-01-01', '1952/03/10'),
      m('c', '1930-1-1', '2020-01-01'),
      m('d', '1940-01-01', '2020-01-01'),
    ]
    expect(computeTopOldestDeceased(members, 10)).toEqual([{ id: 'd', ageYears: 80 }])
  })

  it('9. invalid calendar dates excluded: 1900-02-29 rejected, 2000-02-29 valid', () => {
    const members = [
      m('a', '1900-02-29', '2020-01-01'),
      m('b', '1930-01-01', '1900-02-29'),
      m('c', '2000-02-29', '2020-02-29'),
    ]
    expect(computeTopOldestDeceased(members, 10)).toEqual([{ id: 'c', ageYears: 20 }])
  })

  it('10. ageYears ties broken by birthDate ASC (the earlier-born counts as older)', () => {
    const members = [
      m('x', '1946-05-01', '2016-05-01'),
      m('y', '1946-03-10', '2016-05-01'),
    ]
    expect(computeTopOldestDeceased(members, 10).map((r) => r.id)).toEqual(['y', 'x'])
  })

  it('11. ageYears and birthDate ties broken by lexicographic id ASC', () => {
    const members = [
      m('b', '1946-05-01', '2016-05-01'),
      m('a', '1946-05-01', '2016-05-01'),
    ]
    expect(computeTopOldestDeceased(members, 10).map((r) => r.id)).toEqual(['a', 'b'])
  })

  it('12. birthday exactly on the death date: the new age is reached', () => {
    const members = [m('a', '1950-03-10', '2020-03-10')]
    expect(computeTopOldestDeceased(members, 10)).toEqual([{ id: 'a', ageYears: 70 }])
  })

  it('13. birthday not yet reached on the death date: age minus one', () => {
    const members = [m('a', '1950-03-10', '2020-03-09')]
    expect(computeTopOldestDeceased(members, 10)).toEqual([{ id: 'a', ageYears: 69 }])
  })

  it('14. age 0: born and died in the same year before the first birthday', () => {
    const members = [m('a', '2020-05-10', '2020-08-01')]
    expect(computeTopOldestDeceased(members, 10)).toEqual([{ id: 'a', ageYears: 0 }])
  })

  it('15. determinism: two different input orders yield identical output', () => {
    const a = m('a', '1936-05-01', '2016-05-01')
    const b = m('b', '1926-05-01', '2016-05-01')
    const c = m('c', '1946-05-01', '2016-05-01')
    const d = m('d', '1956-05-01', '2016-05-01')
    const urutanSatu = [a, b, c, d]
    const urutanDua = [d, c, a, b]
    expect(computeTopOldestDeceased(urutanSatu, 10)).toEqual(
      computeTopOldestDeceased(urutanDua, 10),
    )
  })
})
