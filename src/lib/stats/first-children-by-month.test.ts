/**
 * Test first children by month (v345 phase i): 22 cases per
 * contract checklist section 5, test style pattern v339/v343/v344.
 */
import { describe, expect, it } from 'vitest'
import { computeFirstChildrenByMonth } from './first-children-by-month'

const ent = (familyId: string, id: string, birthDate: string) => ({
  familyId,
  child: { id, birthDate },
})

const expectThrow = (records: unknown, detail?: RegExp) => {
  expect(() => computeFirstChildrenByMonth(records)).toThrow(
    detail ?? /^first-children-by-month/,
  )
}

describe('computeFirstChildrenByMonth', () => {
  it('case 1: basic, one family with one child lands in its birth month', () => {
    const r = computeFirstChildrenByMonth([ent('F1', 'c1', '2020-01-15')])
    expect(r.firstChildrenByMonth[0]).toBe(1)
    expect(r.total).toBe(1)
    expect(r.peakMonth).toBe(0)
    expect(r.peakCount).toBe(1)
    expect(r.familiesCounted).toBe(1)
  })

  it('case 2: multiple families accumulate', () => {
    const r = computeFirstChildrenByMonth([
      ent('F1', 'c1', '2020-02-01'),
      ent('F2', 'c2', '2021-02-20'),
      ent('F3', 'c3', '2022-03-03'),
    ])
    expect(r.firstChildrenByMonth[1]).toBe(2)
    expect(r.firstChildrenByMonth[2]).toBe(1)
    expect(r.total).toBe(3)
    expect(r.familiesCounted).toBe(3)
  })

  it('case 3: second and third children not counted, only the earliest', () => {
    const r = computeFirstChildrenByMonth([
      ent('F1', 'k2', '2021-07-02'),
      ent('F1', 'k1', '2019-12-31'),
      ent('F1', 'k3', '2023-05-05'),
    ])
    expect(r.firstChildrenByMonth[11]).toBe(1)
    expect(r.firstChildrenByMonth[6]).toBe(0)
    expect(r.firstChildrenByMonth[4]).toBe(0)
    expect(r.total).toBe(1)
    expect(r.familiesCounted).toBe(1)
  })

  it('case 4: identical birthDate tie within one family takes the first entry', () => {
    const r = computeFirstChildrenByMonth([
      ent('F1', 'pertama', '2020-05-05'),
      ent('F1', 'kedua', '2020-05-05'),
    ])
    expect(r.familiesCounted).toBe(1)
    expect(r.firstChildrenByMonth[4]).toBe(1)
    expect(r.total).toBe(1)
  })

  it('case 5: empty months are 0 across a 12 slot array', () => {
    const r = computeFirstChildrenByMonth([ent('F1', 'c1', '2020-06-10')])
    expect(r.firstChildrenByMonth).toHaveLength(12)
    r.firstChildrenByMonth.forEach((count, month) => {
      expect(count).toBe(month === 5 ? 1 : 0)
    })
  })

  it('case 6: total and familiesCounted exact with duplicate families', () => {
    const r = computeFirstChildrenByMonth([
      ent('F1', 'c1', '2020-06-15'),
      ent('F1', 'c2', '2020-06-20'),
      ent('F2', 'c3', '2021-08-08'),
    ])
    expect(r.total).toBe(2)
    expect(r.familiesCounted).toBe(2)
    expect(r.total).toBe(r.familiesCounted)
  })

  it('case 7: highest peakMonth, ties pick the smallest index', () => {
    const r = computeFirstChildrenByMonth([
      ent('F1', 'c1', '2020-05-01'),
      ent('F2', 'c2', '2021-05-02'),
      ent('F3', 'c3', '2022-11-03'),
      ent('F4', 'c4', '2023-11-04'),
    ])
    expect(r.peakMonth).toBe(4)
    expect(r.peakCount).toBe(2)
  })

  it('case 8: empty input, total 0, familiesCounted 0, peakMonth null, peakCount 0', () => {
    const r = computeFirstChildrenByMonth([])
    expect(r).toEqual({
      firstChildrenByMonth: new Array(12).fill(0),
      total: 0,
      peakMonth: null,
      peakCount: 0,
      familiesCounted: 0,
    })
  })

  it('case 9: shuffled record order yields an identical distribution', () => {
    const a = [
      ent('F1', 'muda', '2021-07-07'),
      ent('F2', 'c', '2018-03-03'),
      ent('F1', 'tua', '2019-01-02'),
    ]
    const b = [a[2], a[0], a[1]]
    expect(computeFirstChildrenByMonth(a)).toEqual(
      computeFirstChildrenByMonth(b),
    )
  })

  it('case 10: non-array input throws with the module prefix', () => {
    expectThrow('bukan array')
    expectThrow(null)
    expectThrow(42)
    expectThrow({})
  })

  it('case 11: non-object entry throws with index', () => {
    expectThrow([null], /entry at index 0/)
    expectThrow([7], /entry at index 0/)
    expectThrow([[ent('F1', 'c', '2020-01-01')]], /entry at index 0/)
    expectThrow([ent('F1', 'c', '2020-01-01'), 'rusak'], /entry at index 1/)
  })

  it('case 12: non-string familyId throws with index', () => {
    expectThrow(
      [{ familyId: 1, child: { id: 'c', birthDate: '2020-01-01' } }],
      /entry at index 0 familyId must be a string/,
    )
  })

  it('case 13: non-object child throws with index', () => {
    expectThrow([{ familyId: 'F1', child: null }], /entry at index 0/)
    expectThrow([{ familyId: 'F1', child: 'x' }], /entry at index 0/)
    expectThrow([{ familyId: 'F1', child: [] }], /entry at index 0/)
  })

  it('case 14: non-string id throws with index', () => {
    expectThrow(
      [{ familyId: 'F1', child: { id: 9, birthDate: '2020-01-01' } }],
      /entry at index 0 id must be a string/,
    )
  })

  it('case 15: non-string birthDate throws with index', () => {
    expectThrow(
      [{ familyId: 'F1', child: { id: 'c', birthDate: 20200101 } }],
      /entry at index 0 birthDate must be a string/,
    )
  })

  it('case 16: a format other than YYYY-MM-DD throws', () => {
    expectThrow([ent('F1', 'c', '2020-1-1')], /format is not YYYY-MM-DD/)
    expectThrow([ent('F1', 'c', '01-01-2020')], /format is not YYYY-MM-DD/)
    expectThrow([ent('F1', 'c', '2020/01/01')], /format is not YYYY-MM-DD/)
    expectThrow([ent('F1', 'c', '2020-01')], /format is not YYYY-MM-DD/)
  })

  it('case 17: month 00 and 13 throw', () => {
    expectThrow([ent('F1', 'c', '2020-00-10')], /month out of range 1..12/)
    expectThrow([ent('F1', 'c', '2020-13-10')], /month out of range 1..12/)
  })

  it('case 18: a day that is invalid on the calendar throws', () => {
    expectThrow([ent('F1', 'c', '2020-02-30')], /is not a valid calendar date/)
    expectThrow([ent('F1', 'c', '2020-04-31')], /is not a valid calendar date/)
    expectThrow([ent('F1', 'c', '2020-01-32')], /is not a valid calendar date/)
  })

  it('case 19: 29 Feb in a non leap year throws, leap years valid', () => {
    expectThrow([ent('F1', 'c', '2023-02-29')], /is not a valid calendar date/)
    const ok = computeFirstChildrenByMonth([ent('F1', 'c', '2024-02-29')])
    expect(ok.firstChildrenByMonth[1]).toBe(1)
  })

  it('case 20: every violation message carries the first-children-by-month prefix', () => {
    const kotor = [
      'bukan array',
      [null],
      [{ familyId: 1, child: { id: 'c', birthDate: '2020-01-01' } }],
      [{ familyId: 'F1', child: null }],
      [{ familyId: 'F1', child: { id: 2, birthDate: '2020-01-01' } }],
      [{ familyId: 'F1', child: { id: 'c', birthDate: true } }],
      [ent('F1', 'c', 'salah')],
      [ent('F1', 'c', '2020-00-01')],
      [ent('F1', 'c', '2021-02-29')],
    ]
    kotor.forEach((records) => {
      expect(() => computeFirstChildrenByMonth(records)).toThrow(
        /^first-children-by-month/,
      )
    })
  })

  it('case 21: does not mutate the input', () => {
    const records = [
      ent('F1', 'c1', '2020-01-01'),
      ent('F1', 'c2', '2021-01-01'),
    ]
    const snapshot = JSON.stringify(records)
    computeFirstChildrenByMonth(records)
    expect(JSON.stringify(records)).toBe(snapshot)
  })

  it('case 22: output holds numbers and peakCount is consistent', () => {
    const r = computeFirstChildrenByMonth([
      ent('F1', 'c1', '2020-07-04'),
      ent('F2', 'c2', '2021-07-11'),
    ])
    r.firstChildrenByMonth.forEach((count) => {
      expect(typeof count).toBe('number')
    })
    expect(typeof r.total).toBe('number')
    expect(typeof r.peakCount).toBe('number')
    expect(typeof r.familiesCounted).toBe('number')
    expect(r.peakMonth).toBe(6)
    expect(r.peakCount).toBe(2)
  })
})
