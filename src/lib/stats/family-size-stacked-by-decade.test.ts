import { describe, it, expect } from 'vitest'
import { computeFamilySizeStackedByDecade } from './family-size-stacked-by-decade'

const entry = (referenceYear: number, childIds: string[]) => ({
  referenceYear,
  childIds,
})

describe('computeFamilySizeStackedByDecade', () => {
  it('empty input yields empty bars without throw', () => {
    expect(computeFamilySizeStackedByDecade([]).bars).toEqual([])
  })

  it('single decade, one family with 2 children: bar two 1 and total 1', () => {
    const res = computeFamilySizeStackedByDecade([entry(1952, ['c1', 'c2'])])
    expect(res.bars).toEqual([
      {
        decade: 1950,
        one: 0,
        two: 1,
        three: 0,
        fourPlus: 0,
        childless: 0,
        total: 1,
      },
    ])
  })

  it('multiple decades sorted ASC despite shuffled input', () => {
    const res = computeFamilySizeStackedByDecade([
      entry(1963, ['a']),
      entry(1951, ['b', 'c', 'd']),
      entry(1968, []),
    ])
    expect(res.bars.map((bar) => bar.decade)).toEqual([1950, 1960])
    expect(res.bars[0].three).toBe(1)
    expect(res.bars[1].one).toBe(1)
    expect(res.bars[1].childless).toBe(1)
  })

  it('fourPlus segment: families with 4, 6, 9 children all land in fourPlus', () => {
    const res = computeFamilySizeStackedByDecade([
      entry(1901, ['a', 'b', 'c', 'd']),
      entry(1905, Array.from({ length: 6 }, (_, i) => `c${i}`)),
      entry(1909, Array.from({ length: 9 }, (_, i) => `c${i}`)),
    ])
    expect(res.bars).toHaveLength(1)
    expect(res.bars[0].fourPlus).toBe(3)
    expect(res.bars[0].one).toBe(0)
    expect(res.bars[0].two).toBe(0)
    expect(res.bars[0].three).toBe(0)
  })

  it('a family with 0 children lands in childless and not in the stack', () => {
    const res = computeFamilySizeStackedByDecade([entry(1975, [])])
    expect(res.bars[0].childless).toBe(1)
    expect(res.bars[0].one).toBe(0)
    expect(res.bars[0].two).toBe(0)
    expect(res.bars[0].three).toBe(0)
    expect(res.bars[0].fourPlus).toBe(0)
    expect(res.bars[0].total).toBe(1)
  })

  it('total = sum of the five segments', () => {
    const res = computeFamilySizeStackedByDecade([
      entry(1920, []),
      entry(1921, ['a']),
      entry(1923, ['a', 'b']),
      entry(1925, ['a', 'b', 'c']),
      entry(1927, ['a', 'b', 'c', 'd']),
      entry(1929, []),
    ])
    const bar = res.bars[0]
    expect(bar.childless).toBe(2)
    expect(bar.one).toBe(1)
    expect(bar.two).toBe(1)
    expect(bar.three).toBe(1)
    expect(bar.fourPlus).toBe(1)
    expect(bar.total).toBe(
      bar.one + bar.two + bar.three + bar.fourPlus + bar.childless,
    )
    expect(bar.total).toBe(6)
  })

  it('empty decade in the middle preserved with all segments 0', () => {
    const res = computeFamilySizeStackedByDecade([
      entry(1912, ['a']),
      entry(1944, ['b', 'c']),
    ])
    expect(res.bars).toEqual([
      {
        decade: 1910,
        one: 1,
        two: 0,
        three: 0,
        fourPlus: 0,
        childless: 0,
        total: 1,
      },
      {
        decade: 1920,
        one: 0,
        two: 0,
        three: 0,
        fourPlus: 0,
        childless: 0,
        total: 0,
      },
      {
        decade: 1930,
        one: 0,
        two: 0,
        three: 0,
        fourPlus: 0,
        childless: 0,
        total: 0,
      },
      {
        decade: 1940,
        one: 0,
        two: 1,
        three: 0,
        fourPlus: 0,
        childless: 0,
        total: 1,
      },
    ])
  })

  it('leading and trailing empty decades trimmed', () => {
    const res = computeFamilySizeStackedByDecade([
      entry(1904, ['a']),
      entry(1950, ['b']),
    ])
    expect(res.bars.map((bar) => bar.decade)).toEqual([1900, 1910, 1920, 1930, 1940, 1950])
    expect(res.bars[0].total).toBe(1)
    expect(res.bars[1].total).toBe(0)
    expect(res.bars[4].total).toBe(0)
    expect(res.bars[5].total).toBe(1)
  })

  it('decade boundary: 1900 and 1909 are both decade 1900, 1910 goes to 1910', () => {
    const res = computeFamilySizeStackedByDecade([
      entry(1900, ['a']),
      entry(1909, ['b']),
      entry(1910, ['c']),
    ])
    expect(res.bars).toHaveLength(2)
    expect(res.bars[0].decade).toBe(1900)
    expect(res.bars[0].total).toBe(2)
    expect(res.bars[1].decade).toBe(1910)
    expect(res.bars[1].total).toBe(1)
  })

  it('negative and small years yield a correct decade without throw', () => {
    const res = computeFamilySizeStackedByDecade([
      entry(45, ['a']),
      entry(-3, ['b']),
    ])
    expect(res.bars.map((bar) => bar.decade)).toEqual([-10, 0, 10, 20, 30, 40])
    expect(res.bars[0].total).toBe(1)
    expect(res.bars[1].total).toBe(0)
    expect(res.bars[4].total).toBe(0)
    expect(res.bars[5].total).toBe(1)
  })

  it('throws when input is not an array', () => {
    expect(() => computeFamilySizeStackedByDecade(undefined)).toThrowError(
      /family-size-stacked-by-decade:/,
    )
    expect(() => computeFamilySizeStackedByDecade(null)).toThrowError(
      /family-size-stacked-by-decade:/,
    )
    expect(() => computeFamilySizeStackedByDecade('1950s')).toThrowError(
      /family-size-stacked-by-decade:/,
    )
  })

  it('throws when an entry is invalid: not an object, referenceYear not a finite integer, childIds not an array of strings', () => {
    const prefix = /family-size-stacked-by-decade:/
    expect(() => computeFamilySizeStackedByDecade([42])).toThrowError(prefix)
    expect(() => computeFamilySizeStackedByDecade([null])).toThrowError(prefix)
    expect(() =>
      computeFamilySizeStackedByDecade([entry(1952.5, [])]),
    ).toThrowError(prefix)
    expect(() =>
      computeFamilySizeStackedByDecade([entry(Number.NaN, [])]),
    ).toThrowError(prefix)
    expect(() =>
      computeFamilySizeStackedByDecade([entry(Number.POSITIVE_INFINITY, [])]),
    ).toThrowError(prefix)
    expect(() =>
      computeFamilySizeStackedByDecade([entry('1952' as unknown as number, [])]),
    ).toThrowError(prefix)
    expect(() =>
      computeFamilySizeStackedByDecade([entry(1952, 'abc' as unknown as string[])]),
    ).toThrowError(prefix)
    expect(() =>
      computeFamilySizeStackedByDecade([entry(1952, ['a', 7 as unknown as string])]),
    ).toThrowError(prefix)
  })

  it('determinism: two different input orders yield identical bars', () => {
    const a = computeFamilySizeStackedByDecade([
      entry(1952, ['a', 'b']),
      entry(1955, ['c']),
      entry(1948, []),
    ])
    const b = computeFamilySizeStackedByDecade([
      entry(1948, []),
      entry(1955, ['c']),
      entry(1952, ['a', 'b']),
    ])
    expect(a.bars).toEqual(b.bars)
  })

  it('several families within one decade accumulate per segment', () => {
    const res = computeFamilySizeStackedByDecade([
      entry(1980, ['a']),
      entry(1982, ['b', 'c']),
      entry(1984, ['d', 'e']),
      entry(1986, ['f', 'g', 'h', 'i']),
      entry(1988, []),
    ])
    expect(res.bars).toHaveLength(1)
    const bar = res.bars[0]
    expect(bar.decade).toBe(1980)
    expect(bar.one).toBe(1)
    expect(bar.two).toBe(2)
    expect(bar.three).toBe(0)
    expect(bar.fourPlus).toBe(1)
    expect(bar.childless).toBe(1)
    expect(bar.total).toBe(5)
  })
})
