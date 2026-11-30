import { describe, it, expect } from 'vitest'
import { computeBirthsByMonth } from './births-by-month'

describe('computeBirthsByMonth', () => {
  it('basic 12 month distribution: each month filled at the right index', () => {
    const res = computeBirthsByMonth([
      { birthDate: '2001-01-15' },
      { birthDate: '2002-02-10' },
      { birthDate: '2003-03-05' },
      { birthDate: '2004-04-20' },
      { birthDate: '2005-05-11' },
      { birthDate: '2006-06-02' },
      { birthDate: '2007-07-30' },
      { birthDate: '2008-08-08' },
      { birthDate: '2009-09-17' },
      { birthDate: '2010-10-25' },
      { birthDate: '2011-11-03' },
      { birthDate: '2012-12-31' },
    ])
    expect(res.birthsByMonth).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1])
    expect(res.total).toBe(12)
    expect(res.peakMonth).toBe(0)
    expect(res.peakCount).toBe(1)
  })

  it('accumulates multiple entries in the same month', () => {
    const res = computeBirthsByMonth([
      { birthDate: '1990-03-01' },
      { birthDate: '1991-03-15' },
      { birthDate: '1992-03-31' },
      { birthDate: '1990-07-04' },
    ])
    expect(res.birthsByMonth[2]).toBe(3)
    expect(res.birthsByMonth[6]).toBe(1)
    expect(res.total).toBe(4)
    expect(res.peakMonth).toBe(2)
    expect(res.peakCount).toBe(3)
  })

  it('shuffled input order yields identical output', () => {
    const entries = [
      { birthDate: '1990-01-01' },
      { birthDate: '1990-06-10' },
      { birthDate: '1990-06-20' },
      { birthDate: '1990-12-25' },
    ]
    const maju = computeBirthsByMonth(entries)
    const acak = computeBirthsByMonth([...entries].reverse())
    expect(acak).toEqual(maju)
    expect(maju.birthsByMonth).toEqual([1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 1])
  })

  it('total exactly equal to the number of entries', () => {
    const res = computeBirthsByMonth([
      { birthDate: '1980-04-01' },
      { birthDate: '1981-05-01' },
      { birthDate: '1982-06-01' },
      { birthDate: '1983-07-01' },
      { birthDate: '1984-08-01' },
    ])
    expect(res.total).toBe(5)
    expect(res.birthsByMonth.reduce((a, b) => a + b, 0)).toBe(res.total)
  })

  it('peakMonth tie picks the smallest index', () => {
    const res = computeBirthsByMonth([
      { birthDate: '1990-02-01' },
      { birthDate: '1990-02-02' },
      { birthDate: '1990-09-01' },
      { birthDate: '1990-09-02' },
      { birthDate: '1990-12-01' },
    ])
    expect(res.peakMonth).toBe(1)
    expect(res.peakCount).toBe(2)
  })

  it('peakMonth and peakCount null when the total is 0', () => {
    const res = computeBirthsByMonth([])
    expect(res.birthsByMonth).toEqual(new Array(12).fill(0))
    expect(res.total).toBe(0)
    expect(res.peakMonth).toBeNull()
    expect(res.peakCount).toBeNull()
  })

  it('empty input yields the full structure without error', () => {
    const res = computeBirthsByMonth([])
    expect(res.birthsByMonth).toHaveLength(12)
    expect(res).toEqual({
      birthsByMonth: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      total: 0,
      peakMonth: null,
      peakCount: null,
    })
  })

  it('throws with the prefix when input is not an array', () => {
    expect(() => computeBirthsByMonth('bukan array')).toThrowError(
      /^births-by-month: input must be an array$/,
    )
    expect(() => computeBirthsByMonth(undefined)).toThrowError(
      /^births-by-month: input must be an array$/,
    )
    expect(() => computeBirthsByMonth({})).toThrowError(
      /^births-by-month: input must be an array$/,
    )
  })

  it('throws with index when an entry is not an object', () => {
    const act = () =>
      computeBirthsByMonth([{ birthDate: '1990-01-01' }, 42] as unknown[])
    expect(act).toThrowError(
      /^births-by-month: entry at index 1 must be an object$/,
    )
  })

  it('throws with index when birthDate is missing', () => {
    const act = () =>
      computeBirthsByMonth([{}, { birthDate: '1990-01-01' }] as unknown[])
    expect(act).toThrowError(
      /^births-by-month: entry at index 0 birthDate must be a string$/,
    )
  })

  it('throws with index when birthDate is not a string', () => {
    const act = () =>
      computeBirthsByMonth([{ birthDate: 19900101 }] as unknown[])
    expect(act).toThrowError(
      /^births-by-month: entry at index 0 birthDate must be a string$/,
    )
  })

  it('throws with index when the format is not YYYY-MM-DD', () => {
    const act = () =>
      computeBirthsByMonth([{ birthDate: '1990/01/01' }])
    expect(act).toThrowError(
      /^births-by-month: entry at index 0 birthDate format is not YYYY-MM-DD$/,
    )
  })

  it('throws on month 00 and month 13', () => {
    const actNol = () => computeBirthsByMonth([{ birthDate: '1990-00-10' }])
    expect(actNol).toThrowError(
      /^births-by-month: entry at index 0 birthDate month out of range 1..12$/,
    )
    const act13 = () => computeBirthsByMonth([{ birthDate: '1990-13-05' }])
    expect(act13).toThrowError(
      /^births-by-month: entry at index 0 birthDate month out of range 1..12$/,
    )
  })

  it('throws when a date is invalid on the calendar (31 April)', () => {
    const act = () => computeBirthsByMonth([{ birthDate: '1990-04-31' }])
    expect(act).toThrowError(
      /^births-by-month: entry at index 0 birthDate is not a valid calendar date$/,
    )
  })

  it('29 Feb in a leap year valid and enters the February index', () => {
    const res = computeBirthsByMonth([
      { birthDate: '2000-02-29' },
      { birthDate: '2024-02-29' },
    ])
    expect(res.birthsByMonth[1]).toBe(2)
    expect(res.total).toBe(2)
  })

  it('29 Feb in a non leap year throws', () => {
    const act = () => computeBirthsByMonth([{ birthDate: '1900-02-29' }])
    expect(act).toThrowError(
      /^births-by-month: entry at index 0 birthDate is not a valid calendar date$/,
    )
    const act2023 = () => computeBirthsByMonth([{ birthDate: '2023-02-29' }])
    expect(act2023).toThrowError(
      /^births-by-month: entry at index 0 birthDate is not a valid calendar date$/,
    )
  })

  it('throws on DD-MM-YYYY format', () => {
    const act = () => computeBirthsByMonth([{ birthDate: '25-12-1990' }])
    expect(act).toThrowError(
      /^births-by-month: entry at index 0 birthDate format is not YYYY-MM-DD$/,
    )
  })

  it('throws with the index of the exact entry in the middle of the array', () => {
    const act = () =>
      computeBirthsByMonth([
        { birthDate: '1990-01-01' },
        { birthDate: '1990-02-01' },
        { birthDate: '1990-02-30' },
      ])
    expect(act).toThrowError(
      /^births-by-month: entry at index 2 birthDate is not a valid calendar date$/,
    )
  })
})
