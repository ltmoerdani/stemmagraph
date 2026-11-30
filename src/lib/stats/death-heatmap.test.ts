import { describe, expect, it } from 'vitest'
import {
  DEATH_HEATMAP_MONTHS,
  DEATH_HEATMAP_PERIOD_SPAN,
  computeDeathHeatmap,
  parseDeathHeatmapEntries,
  type DeathHeatmapPayload,
} from './death-heatmap'

function fullPipe(raw: unknown): DeathHeatmapPayload {
  return computeDeathHeatmap(parseDeathHeatmapEntries(raw))
}

describe('25 year period boundary', () => {
  it('year 1949 lands in period 1925-1949', () => {
    const out = fullPipe([{ yearStart: 1949, monthStart: 6 }])
    expect(out.periods).toEqual([{ start: 1925, label: '1925-1949' }])
  })

  it('year 1950 lands in period 1950-1974, span 25 and month tuple unchanged', () => {
    expect(DEATH_HEATMAP_PERIOD_SPAN).toBe(25)
    expect(DEATH_HEATMAP_MONTHS).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    const out = fullPipe([{ yearStart: 1950, monthStart: 3 }])
    expect(out.periods).toEqual([{ start: 1950, label: '1950-1974' }])
  })
})

describe('month domain', () => {
  it('month 1 enters the first column', () => {
    const out = fullPipe([{ yearStart: 1960, monthStart: 1 }])
    expect(out.matrix).toEqual([[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]])
  })

  it('month 12 enters the last column', () => {
    const out = fullPipe([{ yearStart: 1960, monthStart: 12 }])
    expect(out.matrix).toEqual([[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]])
  })

  it('month 0 invalid, counted in invalidDeaths', () => {
    const out = fullPipe([{ yearStart: 1960, monthStart: 0 }])
    expect(out.validDeaths).toBe(0)
    expect(out.invalidDeaths).toBe(1)
    expect(out.periods).toEqual([])
  })

  it('month 13 invalid, counted in invalidDeaths', () => {
    const out = fullPipe([{ yearStart: 1960, monthStart: 13 }])
    expect(out.validDeaths).toBe(0)
    expect(out.invalidDeaths).toBe(1)
  })
})

describe('year domain', () => {
  it('yearStart null invalid', () => {
    const out = fullPipe([{ yearStart: null, monthStart: 5 }])
    expect(out.invalidDeaths).toBe(1)
    expect(out.validDeaths).toBe(0)
  })

  it('monthStart null invalid', () => {
    const out = fullPipe([{ yearStart: 1960, monthStart: null }])
    expect(out.invalidDeaths).toBe(1)
  })

  it('yearStart 0 invalid (guard BCE)', () => {
    const out = fullPipe([{ yearStart: 0, monthStart: 5 }])
    expect(out.invalidDeaths).toBe(1)
  })

  it('negative yearStart invalid (BCE guard)', () => {
    const out = fullPipe([{ yearStart: -50, monthStart: 5 }])
    expect(out.invalidDeaths).toBe(1)
  })
})

describe('parser strict', () => {
  it('a payload that is not an array throws an Error', () => {
    expect(() => parseDeathHeatmapEntries({ yearStart: 1960 })).toThrow(Error)
  })

  it('non-object element throws an Error with index', () => {
    expect(() => parseDeathHeatmapEntries([{ yearStart: 1960, monthStart: 5 }, 42])).toThrow(
      'entry[1]'
    )
  })

  it('missing field throws an Error with the field name', () => {
    expect(() => parseDeathHeatmapEntries([{ yearStart: 1960 }])).toThrow('monthStart')
  })

  it('wrong field type throws an Error with the field name in the message', () => {
    expect(() => parseDeathHeatmapEntries([{ yearStart: '1960', monthStart: 5 }])).toThrow(
      'yearStart'
    )
    expect(() => parseDeathHeatmapEntries([{ yearStart: 1960, monthStart: true }])).toThrow(
      'monthStart'
    )
  })
})

describe('output shape', () => {
  it('empty input keeps the payload intact without throw', () => {
    const out = fullPipe([])
    expect(out).toEqual({
      months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      periods: [],
      matrix: [],
      validDeaths: 0,
      invalidDeaths: 0,
    })
  })

  it('all invalid still keeps the payload intact with invalidDeaths N', () => {
    const out = fullPipe([
      { yearStart: null, monthStart: null },
      { yearStart: 1960, monthStart: 0 },
    ])
    expect(out.periods).toEqual([])
    expect(out.matrix).toEqual([])
    expect(out.invalidDeaths).toBe(2)
  })

  it('multiple periods ascending by start, matrix rows aligned with periods', () => {
    const out = fullPipe([
      { yearStart: 1960, monthStart: 4 },
      { yearStart: 1901, monthStart: 2 },
      { yearStart: 1999, monthStart: 11 },
    ])
    expect(out.periods.map((p) => p.start)).toEqual([1900, 1950, 1975])
    expect(out.periods.map((p) => p.label)).toEqual(['1900-1924', '1950-1974', '1975-1999'])
    expect(out.matrix).toEqual([
      [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
    ])
    expect(out.validDeaths).toBe(3)
  })
})

describe('aggregate and determinism', () => {
  it('aggregate counts correct for mixed valid and invalid cases', () => {
    const out = fullPipe([
      { yearStart: 1955, monthStart: 7 },
      { yearStart: 1955, monthStart: 7 },
      { yearStart: 1973, monthStart: 7 },
      { yearStart: 1955, monthStart: 2 },
      { yearStart: 1949, monthStart: 7 },
      { yearStart: null, monthStart: 7 },
      { yearStart: 1955, monthStart: 13 },
    ])
    expect(out.validDeaths).toBe(5)
    expect(out.invalidDeaths).toBe(2)
    expect(out.periods.map((p) => p.start)).toEqual([1925, 1950])
    expect(out.matrix[1][6]).toBe(3)
    expect(out.matrix[1][1]).toBe(1)
    expect(out.matrix[0][6]).toBe(1)
  })

  it('determinism: two runs identical even with shuffled input order', () => {
    const a = [
      { yearStart: 1910, monthStart: 9 },
      { yearStart: 1985, monthStart: 1 },
      { yearStart: 1961, monthStart: 12 },
    ]
    const b = [a[2], a[0], a[1]]
    expect(fullPipe(b)).toEqual(fullPipe(a))
  })
})
