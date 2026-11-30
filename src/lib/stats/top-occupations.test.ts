/**
 * Test v333 occupations-topn phase i: 16 vitest cases from contract
 * d232ddf (drafts/kontrak-stg-v333-occupations-topn-2026-10-21.md).
 */
import { describe, expect, it } from 'vitest'
import { parseOccupations, topOccupations } from './top-occupations'

describe('top-occupations phase i', () => {
  it('case 1: empty input yields a zeroed result', () => {
    expect(topOccupations([], 5)).toEqual({
      items: [],
      distinctCount: 0,
      totalValid: 0,
      excludedEmpty: 0,
    })
  })

  it('case 2: basic counting merges identical labels', () => {
    const result = topOccupations(
      [{ occupation: 'Farmer' }, { occupation: 'Teacher' }, { occupation: 'Farmer' }],
      5,
    )
    expect(result.items).toEqual([
      { occupation: 'farmer', count: 2 },
      { occupation: 'teacher', count: 1 },
    ])
    expect(result.totalValid).toBe(3)
  })

  it('case 3: case-folding merge combines spellings with different capitalisation', () => {
    const result = topOccupations(
      [{ occupation: 'Blacksmith' }, { occupation: 'BLACKSMITH' }, { occupation: 'blacksmith' }],
      5,
    )
    expect(result.items).toEqual([{ occupation: 'blacksmith', count: 3 }])
    expect(result.distinctCount).toBe(1)
  })

  it('case 4: consecutive whitespace collapsed into a single space', () => {
    const result = topOccupations(
      [
        { occupation: 'Farm   hand' },
        { occupation: 'Farm \t hand' },
        { occupation: 'farm hand' },
      ],
      5,
    )
    expect(result.items).toEqual([{ occupation: 'farm hand', count: 3 }])
    expect(result.distinctCount).toBe(1)
  })

  it('case 5: alphabetical asc tie-break when counts are equal', () => {
    const result = topOccupations(
      [{ occupation: 'Weaver' }, { occupation: 'Baker' }, { occupation: 'Cooper' }],
      5,
    )
    expect(result.items.map((row) => row.occupation)).toEqual(['baker', 'cooper', 'weaver'])
  })

  it('case 6: count desc ordering takes priority over alphabetical', () => {
    const result = topOccupations(
      [{ occupation: 'Zookeeper' }, { occupation: 'Zookeeper' }, { occupation: 'Astronomer' }],
      5,
    )
    expect(result.items).toEqual([
      { occupation: 'zookeeper', count: 2 },
      { occupation: 'astronomer', count: 1 },
    ])
  })

  it('case 7: limit truncates exactly per rank', () => {
    const result = topOccupations(
      [
        { occupation: 'Farmer' },
        { occupation: 'Farmer' },
        { occupation: 'Farmer' },
        { occupation: 'Miller' },
        { occupation: 'Miller' },
        { occupation: 'Tanner' },
      ],
      2,
    )
    expect(result.items).toEqual([
      { occupation: 'farmer', count: 3 },
      { occupation: 'miller', count: 2 },
    ])
    expect(result.distinctCount).toBe(3)
  })

  it('case 8: a limit above the number of unique labels returns all', () => {
    const result = topOccupations([{ occupation: 'Baker' }, { occupation: 'Smith' }], 10)
    expect(result.items).toEqual([
      { occupation: 'baker', count: 1 },
      { occupation: 'smith', count: 1 },
    ])
    expect(result.distinctCount).toBe(2)
  })

  it('case 9: zero limit throws an Error', () => {
    expect(() => topOccupations([], 0)).toThrow(/limit must be an integer >= 1/)
  })

  it('case 10: non-integer limit throws an Error', () => {
    expect(() => topOccupations([], 1.5)).toThrow(/limit must be an integer >= 1/)
    expect(() => topOccupations([], Number.NaN)).toThrow(/limit must be an integer >= 1/)
  })

  it('case 11: non-array input throws an Error', () => {
    expect(() => topOccupations('bukan array', 5)).toThrow(/payload is not an array/)
    expect(() => topOccupations(null, 5)).toThrow(/payload is not an array/)
    expect(() => topOccupations(undefined, 5)).toThrow(/payload is not an array/)
  })

  it('case 12: non-object element throws an Error with index', () => {
    expect(() => topOccupations([{ occupation: 'Farmer' }, 42], 5)).toThrow(
      /item\[1\]: missing or not an object/,
    )
  })

  it('case 13: missing occupation throws an Error with index', () => {
    expect(() => topOccupations([{}], 5)).toThrow(/item\[0\]\.occupation: missing or not a string/)
  })

  it('case 14: non-string occupation throws an Error with index', () => {
    expect(() => topOccupations([{ occupation: 123 }], 5)).toThrow(
      /item\[0\]\.occupation: missing or not a string/,
    )
  })

  it('case 15: empty strings and whitespace are discarded into excludedEmpty', () => {
    const result = topOccupations(
      [{ occupation: '' }, { occupation: '   ' }, { occupation: '\t' }, { occupation: 'Farmer' }],
      5,
    )
    expect(result.items).toEqual([{ occupation: 'farmer', count: 1 }])
    expect(result.excludedEmpty).toBe(3)
    expect(result.totalValid).toBe(1)
  })

  it('case 16: distinctCount counts unique labels from totalValid', () => {
    const result = topOccupations(
      [
        { occupation: 'Farmer' },
        { occupation: 'FARMER' },
        { occupation: 'Smith' },
        { occupation: 'Smith' },
        { occupation: 'Smith' },
        { occupation: '' },
      ],
      5,
    )
    expect(result.distinctCount).toBe(2)
    expect(result.totalValid).toBe(5)
    expect(result.excludedEmpty).toBe(1)
  })

  it('extra case: the strict parseOccupations parser matches topOccupations', () => {
    expect(parseOccupations([{ occupation: ' Farmer ' }])).toEqual([' Farmer '])
    expect(() => parseOccupations({})).toThrow(/payload is not an array/)
  })
})
