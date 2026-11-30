import { describe, it, expect } from 'vitest'
import {
  computeBirthsByDecade,
  computeCumulativeBirthsByDecade,
} from './births-by-decade'

const entry = (birthDate: string) => ({ birthDate })

describe('computeBirthsByDecade', () => {
  it('empty input yields an empty series without throw', () => {
    expect(computeBirthsByDecade([]).series).toEqual([])
    expect(computeCumulativeBirthsByDecade([]).series).toEqual([])
  })

  it('single decade: all entries consolidated into one row', () => {
    const res = computeBirthsByDecade([
      entry('1952-03-10'),
      entry('1955-07-04'),
      entry('1959-12-31'),
    ])
    expect(res.series).toEqual([{ decade: 1950, count: 3 }])
  })

  it('two decades sorted ASC despite shuffled input', () => {
    const res = computeBirthsByDecade([
      entry('1963-05-05'),
      entry('1951-01-01'),
      entry('1968-11-11'),
    ])
    expect(res.series).toEqual([
      { decade: 1950, count: 1 },
      { decade: 1960, count: 2 },
    ])
  })

  it('multiple entries within one decade accumulate', () => {
    const res = computeBirthsByDecade([
      entry('1980-02-02'),
      entry('1981-03-03'),
      entry('1984-04-04'),
      entry('1989-06-06'),
      entry('1979-12-31'),
    ])
    expect(res.series).toEqual([
      { decade: 1970, count: 1 },
      { decade: 1980, count: 4 },
    ])
  })

  it('leading trim: the range starts at the first recorded decade, inner zeros kept', () => {
    const res = computeBirthsByDecade([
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
    const res = computeBirthsByDecade([
      entry('1904-06-15'),
      entry('1950-08-09'),
    ])
    const last = res.series[res.series.length - 1]
    expect(last.decade).toBe(1950)
    expect(last.count).toBeGreaterThan(0)
  })

  it('inner decades with count 0 preserved so the historical gap stays visible', () => {
    const res = computeBirthsByDecade([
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

  it('boundary 1899 and 1900 fall into different decades', () => {
    const res = computeBirthsByDecade([
      entry('1899-12-31'),
      entry('1900-01-01'),
    ])
    expect(res.series).toEqual([
      { decade: 1890, count: 1 },
      { decade: 1900, count: 1 },
    ])
  })

  it('boundary 1999 and 2000 fall into different decades', () => {
    const res = computeBirthsByDecade([
      entry('1999-07-07'),
      entry('2000-01-02'),
      entry('2000-03-04'),
    ])
    expect(res.series).toEqual([
      { decade: 1990, count: 1 },
      { decade: 2000, count: 2 },
    ])
  })

  it('deterministic with respect to input order in both functions', () => {
    const base = [
      entry('1920-01-01'),
      entry('1925-05-05'),
      entry('1948-02-02'),
      entry('1951-03-03'),
      entry('1951-04-04'),
    ]
    const shuffled = [base[3], base[0], base[4], base[2], base[1]]
    expect(computeBirthsByDecade(shuffled)).toEqual(computeBirthsByDecade(base))
    expect(computeCumulativeBirthsByDecade(shuffled)).toEqual(
      computeCumulativeBirthsByDecade(base),
    )
  })

  it('trim is idempotent: input already inside the result range yields the same series', () => {
    const base = [
      entry('1901-01-01'),
      entry('1930-06-06'),
      entry('1931-07-07'),
    ]
    const first = computeBirthsByDecade(base).series
    const decades = first.map((s) => s.decade)
    const within = base.filter((e) => {
      const d = Math.floor(Number(e.birthDate.slice(0, 4)) / 10) * 10
      return decades.includes(d)
    })
    expect(computeBirthsByDecade(within).series).toEqual(first)
  })
})

describe('computeCumulativeBirthsByDecade', () => {
  it('running sum correct on a series with inner zero decades', () => {
    const res = computeCumulativeBirthsByDecade([
      entry('1901-01-01'),
      entry('1905-05-05'),
      entry('1921-09-09'),
    ])
    expect(res.series).toEqual([
      { decade: 1900, cumulative: 2 },
      { decade: 1910, cumulative: 2 },
      { decade: 1920, cumulative: 3 },
    ])
  })

  it('the cumulative sum rises monotonically and ends at the total births', () => {
    const entries = [
      entry('1910-01-01'),
      entry('1912-02-02'),
      entry('1918-03-03'),
      entry('1920-04-04'),
      entry('1924-05-05'),
      entry('1939-06-06'),
      entry('1939-07-07'),
      entry('1939-08-08'),
    ]
    const res = computeCumulativeBirthsByDecade(entries)
    const flat = res.series.map((s) => s.cumulative)
    for (let i = 1; i < flat.length; i += 1) {
      expect(flat[i]).toBeGreaterThanOrEqual(flat[i - 1])
    }
    expect(flat[flat.length - 1]).toBe(entries.length)
    const totalPerDecade = computeBirthsByDecade(entries).series
    expect(res.series[res.series.length - 1].decade).toBe(
      totalPerDecade[totalPerDecade.length - 1].decade,
    )
  })
})

describe('parsing strict', () => {
  const bothFns = [computeBirthsByDecade, computeCumulativeBirthsByDecade]

  it('non-array input throws a prefixed Error in both functions', () => {
    for (const fn of bothFns) {
      for (const bad of [undefined, null, 42, 'x', {}, true]) {
        expect(() => fn(bad)).toThrowError(/^births-by-decade:/)
      }
    }
  })

  it('non-object entry throws a prefixed Error', () => {
    for (const fn of bothFns) {
      for (const bad of [null, 7, 'str', true, []]) {
        expect(() => fn([bad as unknown])).toThrowError(/^births-by-decade:/)
      }
    }
  })

  it('a non-string birthDate throws a prefixed Error', () => {
    for (const fn of bothFns) {
      for (const bad of [undefined, null, 123, {}, ['2000-01-01']]) {
        expect(() => fn([{ birthDate: bad } as unknown])).toThrowError(
          /^births-by-decade:/,
        )
      }
    }
  })

  it('a malformed date format throws a prefixed Error', () => {
    const badFormats = [
      '2000/01/01',
      '2000-1-1',
      '20000101',
      '2000-01',
      '01-01-2000',
      '2000-01-01T00:00:00Z',
      '2000-01-01 ',
      '',
    ]
    for (const fn of bothFns) {
      for (const bad of badFormats) {
        expect(() => fn([entry(bad)])).toThrowError(/^births-by-decade:/)
      }
    }
  })

  it('invalid calendar dates throw an Error: 29 Feb non leap and month or day out of range', () => {
    const invalidDates = [
      '1900-02-29',
      '2001-02-29',
      '2023-02-29',
      '2001-04-31',
      '2001-06-31',
      '2001-13-01',
      '2001-00-10',
      '2001-01-00',
      '2001-01-32',
    ]
    for (const fn of bothFns) {
      for (const bad of invalidDates) {
        expect(() => fn([entry(bad)])).toThrowError(/^births-by-decade:/)
      }
    }
  })

  it('29 February leap year valid: 2000 and 2004 accepted, the century rule lesson', () => {
    const res = computeBirthsByDecade([
      entry('2000-02-29'),
      entry('2004-02-29'),
    ])
    expect(res.series).toEqual([{ decade: 2000, count: 2 }])
  })
})
