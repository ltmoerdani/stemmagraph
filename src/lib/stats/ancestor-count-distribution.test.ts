/**
 * Test v337 ancestor-count-distribution phase i: 17 vitest cases
 * from contract 45eb5f6
 * (drafts/kontrak-stg-v337-ancestor-count-distribution-2026-10-21.md).
 */
import { describe, expect, it } from 'vitest'
import { computeAncestorCountDistribution } from './ancestor-count-distribution'

/** Helper: buat ancestors ['a1'..'aN']. */
function ids(n: number, prefix = 'a'): string[] {
  return Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`)
}

describe('ancestor-count-distribution phase i', () => {
  it('case 1: empty input yields buckets with 4 entries, count 0 and zero total', () => {
    expect(computeAncestorCountDistribution([])).toEqual({
      buckets: [
        { label: '0-3', count: 0 },
        { label: '4-7', count: 0 },
        { label: '8-11', count: 0 },
        { label: '12-15', count: 0 },
      ],
      totalPersons: 0,
      totalKnownAncestors: 0,
    })
  })

  it('case 2: basic distribution across buckets', () => {
    const result = computeAncestorCountDistribution([
      { personId: 'p1', ancestors: ids(2, 'a') },
      { personId: 'p2', ancestors: ids(5, 'b') },
      { personId: 'p3', ancestors: ids(9, 'c') },
      { personId: 'p4', ancestors: ids(13, 'd') },
    ])
    expect(result.buckets.map((b) => b.count)).toEqual([1, 1, 1, 1])
    expect(result.totalPersons).toBe(4)
    expect(result.totalKnownAncestors).toBe(29)
  })

  it('case 3: duplicate ancestors deduped within one entry', () => {
    const result = computeAncestorCountDistribution([
      { personId: 'p1', ancestors: ['a1', 'a1', 'a2', 'a2', 'a3', 'a1'] },
    ])
    expect(result.buckets[0]).toEqual({ label: '0-3', count: 1 })
    expect(result.totalKnownAncestors).toBe(3)
  })

  it('case 4: individual without ancestors lands in bucket 0-3', () => {
    const result = computeAncestorCountDistribution([
      { personId: 'p1', ancestors: [] },
    ])
    expect(result.buckets[0]).toEqual({ label: '0-3', count: 1 })
    expect(result.totalKnownAncestors).toBe(0)
  })

  it('case 5: 15 ancestors filling 4 generations land in bucket 12-15', () => {
    const result = computeAncestorCountDistribution([
      { personId: 'p1', ancestors: ids(15) },
    ])
    expect(result.buckets[3]).toEqual({ label: '12-15', count: 1 })
    expect(result.totalKnownAncestors).toBe(15)
  })

  it('case 6: 16 ancestors stay in bucket 12-15 (clamped at a 4 generation walk)', () => {
    const result = computeAncestorCountDistribution([
      { personId: 'p1', ancestors: ids(16) },
    ])
    expect(result.buckets[3]).toEqual({ label: '12-15', count: 1 })
    expect(result.totalKnownAncestors).toBe(16)
  })

  it('case 7: totalKnownAncestors is the unique union across entries', () => {
    const result = computeAncestorCountDistribution([
      { personId: 'p1', ancestors: ['a1', 'a2', 'a3'] },
      { personId: 'p2', ancestors: ['a3', 'a4'] },
      { personId: 'p3', ancestors: ['a4', 'a3'] },
    ])
    expect(result.totalKnownAncestors).toBe(4)
    expect(result.totalPersons).toBe(3)
  })

  it('case 8: throws when input is not an array', () => {
    expect(() => computeAncestorCountDistribution('bukan array')).toThrowError(
      'ancestor-count-distribution: payload is not an array',
    )
  })

  it('case 9: throws when entry is not an object', () => {
    expect(() =>
      computeAncestorCountDistribution([{ personId: 'p1', ancestors: [] }, 42]),
    ).toThrowError('ancestor-count-distribution entry[1]: missing or not an object')
  })

  it('case 10: throws when personId is missing', () => {
    expect(() => computeAncestorCountDistribution([{ ancestors: [] }])).toThrowError(
      'ancestor-count-distribution entry[0].personId: missing or not a string',
    )
  })

  it('case 11: throws when personId is not a string', () => {
    expect(() =>
      computeAncestorCountDistribution([{ personId: 7, ancestors: [] }]),
    ).toThrowError('ancestor-count-distribution entry[0].personId: missing or not a string')
  })

  it('case 12: throws when ancestors is missing', () => {
    expect(() => computeAncestorCountDistribution([{ personId: 'p1' }])).toThrowError(
      'ancestor-count-distribution entry[0].ancestors: missing or not an array',
    )
  })

  it('case 13: throws when ancestors is not an array', () => {
    expect(() =>
      computeAncestorCountDistribution([{ personId: 'p1', ancestors: 'a1' }]),
    ).toThrowError('ancestor-count-distribution entry[0].ancestors: missing or not an array')
  })

  it('case 14: throws when an ancestors element is not a string, with indexed position', () => {
    expect(() =>
      computeAncestorCountDistribution([
        { personId: 'p1', ancestors: ['a1'] },
        { personId: 'p2', ancestors: ['a1', null] },
      ]),
    ).toThrowError(
      'ancestor-count-distribution entry[1].ancestors[1]: missing or not a string',
    )
  })

  it('case 15: buckets always 4 entries ascending, count integer non-negative', () => {
    const result = computeAncestorCountDistribution([
      { personId: 'p1', ancestors: ids(12) },
      { personId: 'p2', ancestors: [] },
    ])
    expect(result.buckets).toHaveLength(4)
    expect(result.buckets.map((b) => b.label)).toEqual(['0-3', '4-7', '8-11', '12-15'])
    for (const bucket of result.buckets) {
      expect(Number.isInteger(bucket.count)).toBe(true)
      expect(bucket.count).toBeGreaterThanOrEqual(0)
    }
  })

  it('case 16: duplicate personId across entries still counted as separate individuals', () => {
    const result = computeAncestorCountDistribution([
      { personId: 'p1', ancestors: ['a1'] },
      { personId: 'p1', ancestors: ['a1', 'a2'] },
    ])
    expect(result.totalPersons).toBe(2)
    expect(result.totalKnownAncestors).toBe(2)
    expect(result.buckets[0].count).toBe(2)
  })

  it('case 17: every throw message carries the ancestor-count-distribution prefix', () => {
    const badInputs: unknown[] = [
      null,
      ['bukan objek'],
      [{ ancestors: [] }],
      [{ personId: 'p1', ancestors: 'x' }],
      [{ personId: 'p1', ancestors: [1] }],
    ]
    for (const bad of badInputs) {
      expect(() => computeAncestorCountDistribution(bad)).toThrowError(
        /^ancestor-count-distribution/,
      )
    }
  })
})
