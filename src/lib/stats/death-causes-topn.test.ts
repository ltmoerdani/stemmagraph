/**
 * Test v332 death-causes-topn phase i: 16 vitest cases from the contract
 * e6c8e7e (drafts/kontrak-stg-v332-death-causes-topn-2026-10-21.md).
 */
import { describe, expect, it } from 'vitest'
import { deathCausesTopn, parseDeathCauses } from './death-causes-topn'

describe('death-causes-topn phase i', () => {
  it('case 1: empty input yields a zeroed result', () => {
    expect(deathCausesTopn([], 5)).toEqual({
      items: [],
      distinctCount: 0,
      totalValid: 0,
      excludedEmpty: 0,
    })
  })

  it('case 2: basic counting merges identical labels', () => {
    const result = deathCausesTopn(
      [{ cause: 'Heart disease' }, { cause: 'Stroke' }, { cause: 'Heart disease' }],
      5,
    )
    expect(result.items).toEqual([
      { cause: 'heart disease', count: 2 },
      { cause: 'stroke', count: 1 },
    ])
    expect(result.totalValid).toBe(3)
  })

  it('case 3: case-folding merge combines spellings with different capitalisation', () => {
    const result = deathCausesTopn(
      [{ cause: 'Cancer' }, { cause: 'CANCER' }, { cause: 'cancer' }],
      5,
    )
    expect(result.items).toEqual([{ cause: 'cancer', count: 3 }])
    expect(result.distinctCount).toBe(1)
  })

  it('case 4: consecutive whitespace collapsed into a single space', () => {
    const result = deathCausesTopn(
      [{ cause: 'Heart   disease' }, { cause: 'Heart \t disease' }, { cause: 'Heart disease' }],
      5,
    )
    expect(result.items).toEqual([{ cause: 'heart disease', count: 3 }])
    expect(result.distinctCount).toBe(1)
  })

  it('case 5: alphabetical asc tie-break when counts are equal', () => {
    const result = deathCausesTopn(
      [{ cause: 'Stroke' }, { cause: 'Cancer' }, { cause: 'Anemia' }],
      5,
    )
    expect(result.items.map((row) => row.cause)).toEqual(['anemia', 'cancer', 'stroke'])
  })

  it('case 6: count desc ordering takes priority over alphabetical', () => {
    const result = deathCausesTopn(
      [{ cause: 'Zebra' }, { cause: 'Zebra' }, { cause: 'Alpha' }],
      5,
    )
    expect(result.items.map((row) => row.cause)).toEqual(['zebra', 'alpha'])
  })

  it('case 7: limit truncates exactly at the boundary position', () => {
    const result = deathCausesTopn(
      [
        { cause: 'A' },
        { cause: 'A' },
        { cause: 'A' },
        { cause: 'B' },
        { cause: 'B' },
        { cause: 'C' },
      ],
      2,
    )
    expect(result.items).toEqual([
      { cause: 'a', count: 3 },
      { cause: 'b', count: 2 },
    ])
  })

  it('case 8: zero limit throws an Error', () => {
    expect(() => deathCausesTopn([{ cause: 'x' }], 0)).toThrow(Error)
  })

  it('case 9: non-integer limit throws an Error', () => {
    expect(() => deathCausesTopn([{ cause: 'x' }], 1.5)).toThrow(Error)
    expect(() => deathCausesTopn([{ cause: 'x' }], Number.NaN)).toThrow(Error)
  })

  it('case 10: non-array input throws an Error', () => {
    expect(() => deathCausesTopn('bukan array', 3)).toThrow(/payload is not an array/)
  })

  it('case 11: non-object element throws an Error with index', () => {
    expect(() => deathCausesTopn([{ cause: 'x' }, 'rusak'], 3)).toThrow(/item\[1\]/)
  })

  it('case 12: missing cause throws an Error with index', () => {
    expect(() => deathCausesTopn([{}], 3)).toThrow(/item\[0\]\.cause/)
  })

  it('case 13: non-string cause throws an Error with index', () => {
    expect(() => deathCausesTopn([{ cause: 42 }], 3)).toThrow(/item\[0\]\.cause.*not a string/)
  })

  it('case 14: empty strings and whitespace are discarded into excludedEmpty', () => {
    const result = deathCausesTopn([{ cause: '' }, { cause: '   ' }, { cause: 'Fever' }], 5)
    expect(result.items).toEqual([{ cause: 'fever', count: 1 }])
    expect(result.excludedEmpty).toBe(2)
    expect(result.totalValid).toBe(1)
  })

  it('case 15: distinctCount exact from unique normalized labels', () => {
    const result = deathCausesTopn(
      [{ cause: 'X' }, { cause: 'x ' }, { cause: '  x' }, { cause: 'Y' }],
      5,
    )
    expect(result.distinctCount).toBe(2)
    expect(result.totalValid).toBe(4)
  })

  it('case 16: a limit beyond the number of unique labels returns all', () => {
    const result = deathCausesTopn([{ cause: 'A' }, { cause: 'B' }], 99)
    expect(result.items).toHaveLength(2)
    expect(result.distinctCount).toBe(2)
  })

  it('case 17: deterministic with respect to input order', () => {
    const forward = deathCausesTopn(
      [{ cause: 'P' }, { cause: 'Q' }, { cause: 'P' }],
      5,
    )
    const backward = deathCausesTopn(
      [{ cause: 'P' }, { cause: 'Q' }, { cause: 'P' }].slice().reverse(),
      5,
    )
    expect(forward).toEqual(backward)
  })

  it('case 18: parseDeathCauses passes raw causes through as a string array', () => {
    expect(parseDeathCauses([{ cause: 'A' }, { cause: 'b' }])).toEqual(['A', 'b'])
  })
})
