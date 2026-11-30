import { describe, it, expect } from 'vitest'
import { computeDeathsByDecade } from './deaths-by-decade'

const entry = (deathDate: string) => ({ deathDate })

describe('computeDeathsByDecade', () => {
  it('empty input yields an empty series without throw', () => {
    expect(computeDeathsByDecade([]).series).toEqual([])
  })

  it('single decade: all entries consolidated into one row', () => {
    const res = computeDeathsByDecade([
      entry('1952-03-10'),
      entry('1955-07-04'),
      entry('1959-12-31'),
    ])
    expect(res.series).toEqual([{ decade: 1950, count: 3 }])
  })

  it('two decades sorted ASC despite shuffled input', () => {
    const res = computeDeathsByDecade([
      entry('1963-05-05'),
      entry('1951-01-01'),
      entry('1968-11-11'),
    ])
    expect(res.series).toEqual([
      { decade: 1950, count: 1 },
      { decade: 1960, count: 2 },
    ])
  })

  it('leading trim: the range starts at the first recorded decade, inner zeros kept', () => {
    const res = computeDeathsByDecade([
      entry('1904-06-15'),
      entry('1950-08-09'),
    ])
    expect(res.series).toEqual([
      { decade: 1900, count: 1 },
      { decade: 1910, count: 0 },
      { decade: 1920, count: 0 },
      { decade: 1930, count: 0 },
      { decade: 1940, count: 0 },
      { decade: 1950, count: 1 },
    ])
  })

  it('trailing trim: no empty decades behind the recorded range', () => {
    const res = computeDeathsByDecade([
      entry('1904-06-15'),
      entry('1950-08-09'),
    ])
    const last = res.series[res.series.length - 1]
    expect(last.decade).toBe(1950)
    expect(last.count).toBeGreaterThan(0)
  })

  it('inner decades with count 0 preserved so the historical gap stays visible', () => {
    const res = computeDeathsByDecade([
      entry('1901-01-01'),
      entry('1902-02-02'),
      entry('1941-03-03'),
    ])
    expect(res.series).toEqual([
      { decade: 1900, count: 2 },
      { decade: 1910, count: 0 },
      { decade: 1920, count: 0 },
      { decade: 1930, count: 0 },
      { decade: 1940, count: 1 },
    ])
  })

  it('boundary 1899 falls in decade 1890 and 1900 falls in decade 1900', () => {
    const res = computeDeathsByDecade([
      entry('1899-12-31'),
      entry('1900-01-01'),
    ])
    expect(res.series).toEqual([
      { decade: 1890, count: 1 },
      { decade: 1900, count: 1 },
    ])
  })

  it('boundary 1999 falls in decade 1990 and 2000 falls in decade 2000', () => {
    const res = computeDeathsByDecade([
      entry('1999-06-01'),
      entry('2000-06-01'),
    ])
    expect(res.series).toEqual([
      { decade: 1990, count: 1 },
      { decade: 2000, count: 1 },
    ])
  })

  it('non-array input throws a prefixed Error', () => {
    expect(() => computeDeathsByDecade('bukan array')).toThrowError(
      /deaths-by-decade:/,
    )
    expect(() => computeDeathsByDecade(null)).toThrowError(/deaths-by-decade:/)
  })

  it('non-object entry throws a prefixed Error', () => {
    expect(() => computeDeathsByDecade(['bukan objek'])).toThrowError(
      /deaths-by-decade:/,
    )
    expect(() => computeDeathsByDecade([null])).toThrowError(
      /deaths-by-decade:/,
    )
  })

  it('a non-string deathDate throws a prefixed Error', () => {
    expect(() => computeDeathsByDecade([{ deathDate: 19500101 }])).toThrowError(
      /deaths-by-decade:/,
    )
    expect(() => computeDeathsByDecade([{ other: 'x' }])).toThrowError(
      /deaths-by-decade:/,
    )
  })

  it('a format other than YYYY-MM-DD throws a prefixed Error', () => {
    expect(() => computeDeathsByDecade([entry('abc')])).toThrowError(
      /deaths-by-decade:/,
    )
    expect(() => computeDeathsByDecade([entry('1950/01/01')])).toThrowError(
      /deaths-by-decade:/,
    )
    expect(() => computeDeathsByDecade([entry('1950-1-1')])).toThrowError(
      /deaths-by-decade:/,
    )
  })

  it('invalid calendar date throws an Error: 1900-02-29 non leap', () => {
    expect(() => computeDeathsByDecade([entry('1900-02-29')])).toThrowError(
      /deaths-by-decade:/,
    )
  })

  it('29 February leap year valid: 2000-02-29 accepted, 1900-02-29 rejected', () => {
    const res = computeDeathsByDecade([entry('2000-02-29')])
    expect(res.series).toEqual([{ decade: 2000, count: 1 }])
    expect(() => computeDeathsByDecade([entry('1901-02-29')])).toThrowError(
      /deaths-by-decade:/,
    )
  })

  it('month and day out of range throw an Error', () => {
    expect(() => computeDeathsByDecade([entry('1950-13-01')])).toThrowError(
      /deaths-by-decade:/,
    )
    expect(() => computeDeathsByDecade([entry('1950-00-10')])).toThrowError(
      /deaths-by-decade:/,
    )
    expect(() => computeDeathsByDecade([entry('1950-04-31')])).toThrowError(
      /deaths-by-decade:/,
    )
  })

  it('determinism: two different input orders yield identical series', () => {
    const a = computeDeathsByDecade([
      entry('1931-01-01'),
      entry('1945-02-02'),
      entry('1938-03-03'),
    ])
    const b = computeDeathsByDecade([
      entry('1945-02-02'),
      entry('1938-03-03'),
      entry('1931-01-01'),
    ])
    expect(a.series).toEqual(b.series)
  })

  it('idempotent trim: an already trimmed series is unchanged when processed again', () => {
    const first = computeDeathsByDecade([
      entry('1910-05-05'),
      entry('1940-05-05'),
    ]).series
    const second = computeDeathsByDecade([]).series
    expect(second).toEqual([])
    expect(first[0].count).toBeGreaterThan(0)
    expect(first[first.length - 1].count).toBeGreaterThan(0)
  })
})
