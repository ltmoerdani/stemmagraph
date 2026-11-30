/**
 * Dedicated test v287 phase i: computeFamilySizeStats
 * (src/lib/stats/family-size-stats.ts).
 *
 * Test-only, pure: no DB, no network, no prisma. Cases follow the
 * KUKUH contract list from Ardi, 18 Oct 2026: no families null; families
 * without children go to zero with average zero; odd median; even median; max;
 * bucket boundary 2 and 3; bucket boundary 4 and 5; input order determinism;
 * mixed valid and malformed (excludedCount); large case consistent.
 */

import { describe, expect, it } from 'vitest'
import {
  computeFamilySizeStats,
  type FamilySizeInput,
} from './family-size-stats'

function family(childIds: string[]): FamilySizeInput {
  return { childIds }
}

/* Malformed entry, v283 pattern: childIds is not an array, built through a cast. */
function broken(): FamilySizeInput {
  return { childIds: 'rusak' as unknown as string[] }
}

describe('computeFamilySizeStats (v287 phase i)', () => {
  it('empty families array yields null', () => {
    expect(computeFamilySizeStats([])).toBeNull()
  })

  it('family without children lands in bucket zero with average zero', () => {
    const r = computeFamilySizeStats([family([]), family([])])
    expect(r).not.toBeNull()
    expect(r?.distribution.zero).toBe(2)
    expect(r?.average).toBe(0)
    expect(r?.median).toBe(0)
    expect(r?.max).toBe(0)
    expect(r?.familyCount).toBe(2)
    expect(r?.excludedCount).toBe(0)
  })

  it('all entries malformed yields null even though the families array is not empty', () => {
    expect(computeFamilySizeStats([broken(), broken()])).toBeNull()
  })

  it('odd median: the middle value of 5 families', () => {
    const r = computeFamilySizeStats([
      family(['a']),
      family(['a', 'b', 'c']),
      family([]),
      family(['a', 'b']),
      family(['a', 'b', 'c', 'd', 'e']),
    ])
    // sorted sizes: 0 1 2 3 5, median 2, average 11/5 = 2.2
    expect(r?.median).toBe(2)
    expect(r?.average).toBe(2.2)
    expect(r?.max).toBe(5)
    expect(r?.familyCount).toBe(5)
  })

  it('even median: mean of the two middle values', () => {
    const r = computeFamilySizeStats([
      family(['a']),
      family(['a', 'b']),
      family(['a', 'b', 'c']),
      family(['a', 'b', 'c', 'd']),
    ])
    // sorted sizes: 1 2 3 4, median (2+3)/2 = 2.5, average 10/4 = 2.5
    expect(r?.median).toBe(2.5)
    expect(r?.average).toBe(2.5)
  })

  it('max takes the largest family size', () => {
    const r = computeFamilySizeStats([
      family(['a']),
      family(['a', 'b', 'c', 'd', 'e', 'f', 'g']),
      family(['a', 'b']),
    ])
    expect(r?.max).toBe(7)
    expect(r?.distribution.fivePlus).toBe(1)
  })

  it('bucket boundaries 2 and 3: size 2 oneToTwo, size 3 threeToFour', () => {
    const r = computeFamilySizeStats([family(['a', 'b']), family(['a', 'b', 'c'])])
    expect(r?.distribution.oneToTwo).toBe(1)
    expect(r?.distribution.threeToFour).toBe(1)
    expect(r?.distribution.zero).toBe(0)
    expect(r?.distribution.fivePlus).toBe(0)
  })

  it('bucket boundaries 4 and 5: size 4 threeToFour, size 5 fivePlus', () => {
    const r = computeFamilySizeStats([
      family(['a', 'b', 'c', 'd']),
      family(['a', 'b', 'c', 'd', 'e']),
    ])
    expect(r?.distribution.threeToFour).toBe(1)
    expect(r?.distribution.fivePlus).toBe(1)
    expect(r?.distribution.oneToTwo).toBe(0)
  })

  it('determinism: input order does not change the aggregate result', () => {
    const a = [
      family(['a', 'b', 'c']),
      family([]),
      family(['x', 'y']),
      family(['p', 'q', 'r', 's']),
    ]
    const b = [
      family(['p', 'q', 'r', 's']),
      family(['x', 'y']),
      family(['a', 'b', 'c']),
      family([]),
    ]
    expect(computeFamilySizeStats(a)).toEqual(computeFamilySizeStats(b))
  })

  it('mixed valid and malformed: excludedCount correct, valid families still counted', () => {
    const r = computeFamilySizeStats([
      family(['a']),
      broken(),
      family(['a', 'b', 'c']),
      broken(),
      family([]),
    ])
    expect(r).not.toBeNull()
    expect(r?.familyCount).toBe(3)
    expect(r?.excludedCount).toBe(2)
    // sizes: 0 1 3, total 4, average 4/3 = 1.333 rounded to 1.3
    expect(r?.average).toBe(1.3)
    expect(r?.median).toBe(1)
    expect(r?.distribution.zero).toBe(1)
    expect(r?.distribution.oneToTwo).toBe(1)
    expect(r?.distribution.threeToFour).toBe(1)
  })

  it('large case consistent: 200 families with a repeating pattern', () => {
    const families: FamilySizeInput[] = []
    for (let i = 0; i < 200; i += 1) {
      const size = i % 8 // 0 through 7, each 25 times
      families.push(family(Array.from({ length: size }, (_, k) => `c${k}`)))
    }
    const r = computeFamilySizeStats(families)
    expect(r).not.toBeNull()
    expect(r?.familyCount).toBe(200)
    expect(r?.excludedCount).toBe(0)
    // total sizes = 25 * (0+1+...+7) = 25 * 28 = 700, average 3.5
    expect(r?.average).toBe(3.5)
    // median: sorted element 99 = 3 and element 100 = 4 (0-based), mean 3.5
    expect(r?.median).toBe(3.5)
    expect(r?.max).toBe(7)
    expect(r?.distribution.zero).toBe(25)
    expect(r?.distribution.oneToTwo).toBe(50)
    expect(r?.distribution.threeToFour).toBe(50)
    expect(r?.distribution.fivePlus).toBe(75)
    // the sum of all buckets equals familyCount
    const d = r?.distribution
    expect(d ? d.zero + d.oneToTwo + d.threeToFour + d.fivePlus : -1).toBe(200)
  })

  it('1-decimal rounding: an average of 5/3 shows as 1.7', () => {
    const r = computeFamilySizeStats([
      family(['a', 'b', 'c']),
      family(['d', 'e']),
      family([]),
    ])
    // total 5 from 3 families: 1.6666 rounded to 1.7
    expect(r?.average).toBe(1.7)
    expect(r?.median).toBe(2)
  })
})
