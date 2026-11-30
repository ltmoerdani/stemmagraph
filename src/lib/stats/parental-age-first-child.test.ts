import { describe, expect, it } from 'vitest'
import {
  computeParentalAgeFirstChildDistribution,
  parseFirstChildRecords,
  type FirstChildRecord,
} from './parental-age-first-child'

/* A fully EXACT date from three components. */
function d(y: number, m: number, dd: number) {
  return { dateKind: 'EXACT', yearStart: y, monthStart: m, dayStart: dd }
}

interface Ortu {
  id: string
  y: number
  m: number
  d: number
}

/* A parent with a fully EXACT date. */
function ortu(o: Ortu) {
  return { id: o.id, birthDate: d(o.y, o.m, o.d) }
}

/** Compact child record: a null child means a null birthDate. */
function rec(
  childId: string,
  child: { y: number; m: number; d: number } | null,
  father: Ortu | null,
  mother: Ortu | null,
): FirstChildRecord {
  return {
    childId,
    birthDate: child === null ? null : d(child.y, child.m, child.d),
    father: father === null ? null : ortu(father),
    mother: mother === null ? null : ortu(mother),
  }
}

describe('parental age at first child distribution (v329 phase i)', () => {
  it('case 1: empty input, both series empty', () => {
    const out = computeParentalAgeFirstChildDistribution([])
    expect(out.father).toEqual({ bands: [], count: 0 })
    expect(out.mother).toEqual({ bands: [], count: 0 })
  })

  it('case 2: one child with a father and a mother, band per age', () => {
    const out = computeParentalAgeFirstChildDistribution([
      rec('c1', { y: 1990, m: 6, d: 15 }, { id: 'f1', y: 1965, m: 3, d: 10 }, { id: 'm1', y: 1968, m: 9, d: 20 }),
    ])
    expect(out.father.count).toBe(1)
    expect(out.father.bands).toEqual([{ label: '25-29', count: 1 }])
    expect(out.mother.count).toBe(1)
    expect(out.mother.bands).toEqual([{ label: '20-24', count: 1 }])
  })

  it('case 3: the first child is not the first input row (the earlier child sits second)', () => {
    const out = computeParentalAgeFirstChildDistribution([
      rec('c1', { y: 1995, m: 1, d: 1 }, { id: 'f1', y: 1970, m: 1, d: 1 }, null),
      rec('c0', { y: 1990, m: 1, d: 1 }, { id: 'f1', y: 1970, m: 1, d: 1 }, null),
    ])
    expect(out.father.count).toBe(1)
    expect(out.father.bands).toEqual([{ label: '20-24', count: 1 }])
  })

  it('case 4: same birth date, tie-break by ascending childId', () => {
    const out = computeParentalAgeFirstChildDistribution([
      rec('cz', { y: 1990, m: 5, d: 5 }, { id: 'f1', y: 1960, m: 1, d: 1 }, null),
      rec('ca', { y: 1990, m: 5, d: 5 }, { id: 'f1', y: 1955, m: 1, d: 1 }, null),
    ])
    expect(out.father.count).toBe(1)
    expect(out.father.bands).toEqual([{ label: '35-39', count: 1 }])
  })

  it('case 5: father null in every record, father series empty and mother series filled', () => {
    const out = computeParentalAgeFirstChildDistribution([
      rec('c1', { y: 1990, m: 1, d: 1 }, null, { id: 'm1', y: 1965, m: 1, d: 1 }),
    ])
    expect(out.father).toEqual({ bands: [], count: 0 })
    expect(out.mother.count).toBe(1)
  })

  it('case 6: child birthDate with a dateKind other than EXACT ignored by the series', () => {
    const record: FirstChildRecord = {
      childId: 'c1',
      birthDate: { dateKind: 'ABOUT', yearStart: 1990, monthStart: 1, dayStart: 1 },
      father: { id: 'f1', birthDate: d(1965, 1, 1) },
      mother: null,
    }
    const out = computeParentalAgeFirstChildDistribution([record])
    expect(out.father).toEqual({ bands: [], count: 0 })
  })

  it('case 7: partial date components (monthStart null) ignored', () => {
    const record: FirstChildRecord = {
      childId: 'c1',
      birthDate: { dateKind: 'EXACT', yearStart: 1990, monthStart: null, dayStart: 1 },
      father: null,
      mother: { id: 'm1', birthDate: d(1965, 1, 1) },
    }
    const out = computeParentalAgeFirstChildDistribution([record])
    expect(out.mother).toEqual({ bands: [], count: 0 })
  })

  it('case 8: negative age (parent born after the child) discarded', () => {
    const out = computeParentalAgeFirstChildDistribution([
      rec('c1', { y: 1960, m: 1, d: 1 }, { id: 'f1', y: 1980, m: 1, d: 1 }, null),
    ])
    expect(out.father).toEqual({ bands: [], count: 0 })
  })

  it('case 9: exact 5 year bands for several ages', () => {
    const out = computeParentalAgeFirstChildDistribution([
      rec('c1', { y: 1990, m: 6, d: 1 }, { id: 'f1', y: 1990, m: 5, d: 1 }, null),
      rec('c2', { y: 1990, m: 6, d: 1 }, { id: 'f2', y: 1985, m: 6, d: 1 }, null),
      rec('c3', { y: 1990, m: 6, d: 1 }, { id: 'f3', y: 1960, m: 6, d: 2 }, null),
      rec('c4', { y: 1990, m: 6, d: 1 }, { id: 'f4', y: 1960, m: 6, d: 1 }, null),
    ])
    expect(out.father.bands).toEqual([
      { label: '0-4', count: 1 },
      { label: '5-9', count: 1 },
      { label: '10-14', count: 0 },
      { label: '15-19', count: 0 },
      { label: '20-24', count: 0 },
      { label: '25-29', count: 1 },
      { label: '30-34', count: 1 },
    ])
    expect(out.father.count).toBe(4)
  })

  it('case 10: leading zero bands trimmed', () => {
    const out = computeParentalAgeFirstChildDistribution([
      rec('c1', { y: 2000, m: 1, d: 1 }, { id: 'f1', y: 1950, m: 1, d: 1 }, null),
      rec('c2', { y: 2000, m: 1, d: 1 }, { id: 'f2', y: 1975, m: 1, d: 1 }, null),
    ])
    expect(out.father.bands).toEqual([
      { label: '25-29', count: 1 },
      { label: '30-34', count: 0 },
      { label: '35-39', count: 0 },
      { label: '40-44', count: 0 },
      { label: '45-49', count: 0 },
      { label: '50-54', count: 1 },
    ])
  })

  it('case 11: trailing zero bands trimmed', () => {
    const out = computeParentalAgeFirstChildDistribution([
      rec('c1', { y: 2000, m: 1, d: 1 }, { id: 'f1', y: 1999, m: 1, d: 1 }, null),
      rec('c2', { y: 2000, m: 1, d: 1 }, { id: 'f2', y: 1970, m: 1, d: 2 }, null),
    ])
    expect(out.father.bands).toEqual([
      { label: '0-4', count: 1 },
      { label: '5-9', count: 0 },
      { label: '10-14', count: 0 },
      { label: '15-19', count: 0 },
      { label: '20-24', count: 0 },
      { label: '25-29', count: 1 },
    ])
  })

  it('case 12: interior zero bands preserved', () => {
    const out = computeParentalAgeFirstChildDistribution([
      rec('c1', { y: 2000, m: 1, d: 1 }, { id: 'f1', y: 1998, m: 1, d: 1 }, null),
      rec('c2', { y: 2000, m: 1, d: 1 }, { id: 'f2', y: 1950, m: 1, d: 1 }, null),
    ])
    expect(out.father.bands).toEqual([
      { label: '0-4', count: 1 },
      { label: '5-9', count: 0 },
      { label: '10-14', count: 0 },
      { label: '15-19', count: 0 },
      { label: '20-24', count: 0 },
      { label: '25-29', count: 0 },
      { label: '30-34', count: 0 },
      { label: '35-39', count: 0 },
      { label: '40-44', count: 0 },
      { label: '45-49', count: 0 },
      { label: '50-54', count: 1 },
    ])
  })

  it('case 13: two independent full series', () => {
    const out = computeParentalAgeFirstChildDistribution([
      rec('c1', { y: 1990, m: 1, d: 1 }, { id: 'f1', y: 1950, m: 1, d: 1 }, { id: 'm1', y: 1988, m: 1, d: 1 }),
      rec('c2', { y: 1992, m: 1, d: 1 }, null, { id: 'm2', y: 1940, m: 1, d: 1 }),
    ])
    expect(out.father.bands).toEqual([{ label: '40-44', count: 1 }])
    expect(out.father.count).toBe(1)
    expect(out.mother.bands).toEqual([
      { label: '0-4', count: 1 },
      { label: '5-9', count: 0 },
      { label: '10-14', count: 0 },
      { label: '15-19', count: 0 },
      { label: '20-24', count: 0 },
      { label: '25-29', count: 0 },
      { label: '30-34', count: 0 },
      { label: '35-39', count: 0 },
      { label: '40-44', count: 0 },
      { label: '45-49', count: 0 },
      { label: '50-54', count: 1 },
    ])
    expect(out.mother.count).toBe(2)
  })

  it('case 14: parser throws when input is not an array', () => {
    expect(() => parseFirstChildRecords({})).toThrow(/parental-age-first-child/)
    expect(() => parseFirstChildRecords(42)).toThrow(/payload is not an array/)
  })

  it('case 15: parser throws when an element is not an object, the message carries the index', () => {
    expect(() => parseFirstChildRecords([{ childId: 'c1' }, 42])).toThrow(
      /parental-age-first-child record\[1\]/,
    )
  })

  it('case 16: parser throws when childId is missing', () => {
    expect(() => parseFirstChildRecords([{ father: null, mother: null }])).toThrow(
      /record\[0\].childId: missing or not a string/,
    )
  })
})
