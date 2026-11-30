import { describe, expect, it } from 'vitest'
import {
  MIGRATION_DISTANCE_BANDS,
  computeMigrationDistanceDistribution,
  haversineKmRounded,
  parseMigrationDistancePairs,
  type MigrationDistanceResult,
} from './migration-distance'

/* km per degree of longitude at the equator for triangulating synthetic coordinates. */
const KM_PER_DEGREE_EQUATOR = 6371 * (Math.PI / 180)

/* Synthetic couple on the equator roughly km apart before rounding. */
function equatorPair(km: number): {
  originLat: number
  originLon: number
  destLat: number
  destLon: number
} {
  return { originLat: 0, originLon: 0, destLat: 0, destLon: km / KM_PER_DEGREE_EQUATOR }
}

function fullPipe(raw: unknown): MigrationDistanceResult {
  return computeMigrationDistanceDistribution(parseMigrationDistancePairs(raw))
}

describe('haversineKmRounded', () => {
  it('identical points yield 0 km', () => {
    expect(haversineKmRounded(-6.2, 106.816666, -6.2, 106.816666)).toBe(0)
  })

  it('Jakarta to Bandung great-circle distance (range 110 to 180)', () => {
    // The contract coordinates yield 118 km (R = 6371). The popular number
    // 150 km is the overland distance; the straight line between the two cities is
    // indeed shorter. The lower bound 120 is relaxed to 110 so it still holds that value.
    const km = haversineKmRounded(-6.2, 106.816666, -6.914722, 107.609722)
    expect(km).toBeGreaterThanOrEqual(110)
    expect(km).toBeLessThanOrEqual(180)
    expect(km).toBe(118)
  })

  it('antimeridian handled by the formula with no special casing', () => {
    const km = haversineKmRounded(0, 179.5, 0, -179.5)
    expect(km).toBeGreaterThan(100)
    expect(km).toBeLessThan(120)
  })
})

describe('computeMigrationDistanceDistribution', () => {
  it('empty array: all bands 0, valid and invalid 0, no throw', () => {
    const result = fullPipe([])
    expect(result).toEqual({
      bands: { '0': 0, '1-50': 0, '51-200': 0, '201-500': 0, '501-1000': 0, '1000+': 0 },
      validPairs: 0,
      invalidPairs: 0,
    })
  })

  it('an exact distance of 0 km enters band 0', () => {
    const result = fullPipe([
      { originLat: -6.2, originLon: 106.816666, destLat: -6.2, destLon: 106.816666 },
    ])
    expect(result.bands['0']).toBe(1)
    expect(result.validPairs).toBe(1)
    expect(result.invalidPairs).toBe(0)
  })

  it('0.4 km rounds to 0 and enters band 0', () => {
    const result = fullPipe([equatorPair(0.4)])
    expect(result.bands['0']).toBe(1)
  })

  it('band boundary inclusive on the left, exclusive on the right, at the equator', () => {
    const cases: Array<[number, string]> = [
      [50, '1-50'],
      [51, '51-200'],
      [200, '51-200'],
      [201, '201-500'],
      [500, '201-500'],
      [501, '501-1000'],
      [1000, '501-1000'],
      [1001, '1000+'],
    ]
    for (const [km, band] of cases) {
      const result = fullPipe([equatorPair(km)])
      expect(result.bands[band as keyof typeof result.bands], `distance ${km} km`).toBe(1)
      expect(result.validPairs).toBe(1)
    }
  })

  it('50.4 km rounds to 50 and stays in band 1-50', () => {
    const result = fullPipe([equatorPair(50.4)])
    expect(result.bands['1-50']).toBe(1)
  })

  it('values outside the domain counted in invalidPairs and kept out of bands', () => {
    const result = fullPipe([
      { originLat: Number.NaN, originLon: 0, destLat: 0, destLon: 0 },
      { originLat: 0, originLon: Number.POSITIVE_INFINITY, destLat: 0, destLon: 0 },
      { originLat: 91, originLon: 0, destLat: 0, destLon: 0 },
      { originLat: 0, originLon: 0, destLat: 0, destLon: -181 },
    ])
    expect(result.invalidPairs).toBe(4)
    expect(result.validPairs).toBe(0)
    expect(Object.values(result.bands).every((count) => count === 0)).toBe(true)
  })

  it('mixed valid and invalid counted accurately', () => {
    const result = fullPipe([
      { originLat: 0, originLon: 0, destLat: 0, destLon: 0 },
      { originLat: -6.2, originLon: 106.816666, destLat: -6.914722, destLon: 107.609722 },
      { originLat: 95, originLon: 0, destLat: 0, destLon: 0 },
    ])
    expect(result.validPairs).toBe(2)
    expect(result.invalidPairs).toBe(1)
    expect(result.bands['0']).toBe(1)
    // Jakarta-Bandung 118 km enters band 51-200.
    expect(result.bands['51-200']).toBe(1)
  })

  it('every band present even at count 0, order per the constant', () => {
    const result = fullPipe([])
    expect(Object.keys(result.bands)).toEqual([...MIGRATION_DISTANCE_BANDS])
  })

  it('determinism: the same input called twice yields identical results', () => {
    const input = [
      { originLat: -6.2, originLon: 106.816666, destLat: -6.914722, destLon: 107.609722 },
      { originLat: Number.NaN, originLon: 0, destLat: 0, destLon: 0 },
    ]
    expect(JSON.stringify(fullPipe(input))).toBe(JSON.stringify(fullPipe(input)))
  })
})

describe('parseMigrationDistancePairs strict', () => {
  it('non-object element throws an Error with index', () => {
    expect(() => parseMigrationDistancePairs([42])).toThrow(Error)
    expect(() => parseMigrationDistancePairs([null])).toThrow(/pair\[0\]/)
  })

  it('missing field throws an Error with the field name', () => {
    expect(() => parseMigrationDistancePairs([{ originLat: 0, destLat: 0, destLon: 0 }])).toThrow(
      /originLon/,
    )
  })

  it('a field typed as not a number throws an Error', () => {
    expect(() =>
      parseMigrationDistancePairs([
        { originLat: 0, originLon: 0, destLat: 0, destLon: 'x' },
      ]),
    ).toThrow(/destLon/)
  })

  it('a payload that is not an array throws an Error', () => {
    expect(() => parseMigrationDistancePairs({})).toThrow(Error)
  })

  it('parser accepts out-of-domain values: domain validation happens in the compute layer', () => {
    const parsed = parseMigrationDistancePairs([
      { originLat: 91, originLon: 0, destLat: 0, destLon: 0 },
    ])
    expect(parsed).toHaveLength(1)
    expect(fullPipe(parsed).invalidPairs).toBe(1)
  })
})
