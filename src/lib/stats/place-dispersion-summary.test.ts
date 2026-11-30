import { describe, expect, it } from 'vitest'
import { computePlaceDispersionSummary } from './place-dispersion-summary'

const entry = (personId: string, places: string[]) => ({ personId, places })
/* Deliberately malformed entry: tests runtime validation, so components are widened. */
const brokenEntry = (personId: unknown, places: unknown) => ({ personId, places })

describe('computePlaceDispersionSummary', () => {
  it('case 1: several people, average and totalPlaces accurate', () => {
    const result = computePlaceDispersionSummary([
      entry('p1', ['Amsterdam', 'Rotterdam']),
      entry('p2', ['Utrecht']),
      entry('p3', ['Den Haag', 'Leiden', 'Delft']),
    ])
    expect(result.sampled).toBe(3)
    expect(result.totalPlaces).toBe(6)
    expect(result.average).toBe(2)
    expect(result.distribution).toEqual({ '1': 1, '2': 1, '3': 1, '4': 0, '5+': 0 })
  })

  it('case 2: determinism across shuffled input order', () => {
    const a = [
      entry('p1', ['A']),
      entry('p2', ['B', 'C']),
      entry('p3', ['D', 'E', 'F', 'G']),
    ]
    const b = [a[2], a[0], a[1]]
    expect(computePlaceDispersionSummary(a)).toEqual(computePlaceDispersionSummary(b))
  })

  it('case 3: one person, one place', () => {
    const result = computePlaceDispersionSummary([entry('p1', ['Solo'])])
    expect(result).toEqual({
      average: 1,
      sampled: 1,
      totalPlaces: 1,
      distribution: { '1': 1, '2': 0, '3': 0, '4': 0, '5+': 0 },
    })
  })

  it('case 4: empty input, fully zeroed distribution, average 0', () => {
    const result = computePlaceDispersionSummary([])
    expect(result).toEqual({
      average: 0,
      sampled: 0,
      totalPlaces: 0,
      distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5+': 0 },
    })
  })

  it('case 5: everyone without places, sampled 0', () => {
    const result = computePlaceDispersionSummary([entry('p1', []), entry('p2', [])])
    expect(result.sampled).toBe(0)
    expect(result.totalPlaces).toBe(0)
    expect(result.average).toBe(0)
    expect(result.distribution).toEqual({ '1': 0, '2': 0, '3': 0, '4': 0, '5+': 0 })
  })

  it('case 6: case-sensitive dedupe, Berlin and berlin are two values', () => {
    const result = computePlaceDispersionSummary([entry('p1', ['Berlin', 'berlin'])])
    expect(result.totalPlaces).toBe(2)
    expect(result.distribution['2']).toBe(1)
  })

  it('case 7: identical values deduped to one', () => {
    const result = computePlaceDispersionSummary([entry('p1', ['Library', 'Library', 'Library'])])
    expect(result.totalPlaces).toBe(1)
    expect(result.distribution['1']).toBe(1)
  })

  it('case 8: whitespace trimmed and empty strings skipped', () => {
    const result = computePlaceDispersionSummary([entry('p1', ['  Roma  ', '', '   ', 'Roma', 'N apoli'])])
    expect(result.totalPlaces).toBe(2)
    expect(result.distribution['2']).toBe(1)
  })

  it('case 9: people without a valid place leave sampled', () => {
    const result = computePlaceDispersionSummary([entry('p1', []), entry('p2', ['Kudus']), entry('p3', ['', ' '])])
    expect(result.sampled).toBe(1)
    expect(result.average).toBe(1)
    expect(result.distribution['1']).toBe(1)
  })

  it('case 10: boundary 4 enters bucket 4', () => {
    const result = computePlaceDispersionSummary([entry('p1', ['a', 'b', 'c', 'd'])])
    expect(result.distribution['4']).toBe(1)
    expect(result.distribution['5+']).toBe(0)
  })

  it('case 11: distinct 5 and 7 enter bucket 5+', () => {
    const result = computePlaceDispersionSummary([
      entry('p1', ['a', 'b', 'c', 'd', 'e']),
      entry('p2', ['a', 'b', 'c', 'd', 'e', 'f', 'g']),
    ])
    expect(result.distribution['5+']).toBe(2)
    expect(result.average).toBe(6)
  })

  it('case 12: rounding to 2 decimals', () => {
    const result = computePlaceDispersionSummary([
      entry('p1', ['a', 'b', 'c']),
      entry('p2', ['a']),
    ])
    expect(result.average).toBe(2)
    const result2 = computePlaceDispersionSummary([
      entry('p1', ['a', 'b']),
      entry('p2', ['a', 'b', 'c']),
      entry('p3', ['a']),
    ])
    expect(result2.average).toBe(2)
    const result3 = computePlaceDispersionSummary([
      entry('p1', ['a', 'b']),
      entry('p2', ['a']),
    ])
    expect(result3.average).toBe(1.5)
    const result4 = computePlaceDispersionSummary([
      entry('p1', ['a', 'b', 'c', 'd', 'e']),
      entry('p2', ['a', 'b', 'c']),
      entry('p3', ['a']),
    ])
    expect(result4.average).toBe(3)
  })

  it('case 13: duplicate personId counted as two separate samples', () => {
    const result = computePlaceDispersionSummary([entry('p1', ['a']), entry('p1', ['b', 'c'])])
    expect(result.sampled).toBe(2)
    expect(result.totalPlaces).toBe(3)
    expect(result.average).toBe(1.5)
  })

  it('case 14: throws when records is not an array', () => {
    expect(() => computePlaceDispersionSummary('bukan')).toThrowError(/place-dispersion-summary/)
    expect(() => computePlaceDispersionSummary(null)).toThrowError(/place-dispersion-summary/)
    expect(() => computePlaceDispersionSummary({})).toThrowError(/place-dispersion-summary/)
  })

  it('case 15: throws on a non-object entry and an invalid personId', () => {
    expect(() => computePlaceDispersionSummary([42])).toThrowError(/index 0 must be an object/)
    expect(() => computePlaceDispersionSummary([entry('p1', ['a']), 'x'])).toThrowError(/index 1 must be an object/)
    expect(() => computePlaceDispersionSummary([brokenEntry(42, ['a'])])).toThrowError(/personId must be a string/)
    expect(() => computePlaceDispersionSummary([entry('', ['a'])])).toThrowError(/personId must not be an empty string/)
  })

  it('case 16: throws on invalid places and invalid places elements', () => {
    expect(() => computePlaceDispersionSummary([brokenEntry('p1', 'bukan')])).toThrowError(/places must be an array/)
    expect(() => computePlaceDispersionSummary([brokenEntry('p1', ['a', 7])])).toThrowError(
      /places element at index 1 must be a string/,
    )
  })

  it('case 17: a fractional result rounded to 2 decimals', () => {
    const result = computePlaceDispersionSummary([
      entry('p1', ['a', 'b', 'c']),
      entry('p2', ['a']),
      entry('p3', ['a', 'b']),
    ])
    expect(result.average).toBe(2)
  })

  it('case 18: rounding of a real fractional value', () => {
    const result = computePlaceDispersionSummary([
      entry('p1', ['a']),
      entry('p2', ['a', 'b']),
      entry('p3', ['a', 'b', 'c', 'd']),
    ])
    expect(result.average).toBe(2.33)
  })
})
