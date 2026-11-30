/**
 * Migration distance distribution (v319 phase i): pure module for the
 * cross-generation migration distance distribution, pillar 2 of
 * VISION-stemmagraph. Anchor: wt_statistic.php line 638
 * getMigrationDistanceDistribution delegating to
 * PlaceDispersionRepository::getMigrationDistanceDistribution. No server/
 * imports, no prisma, no fetch: a pure transformation of a coordinate pair
 * array into a band distribution.
 *
 * FORMULA: haversine with earth radius R = 6371 km, the result rounded to the
 * nearest integer km (Math.round). The antimeridian guard comes for free from
 * the haversine formula, with no extra special handling.
 *
 * Two layers of checking, kept strictly separate (pattern v308/v318):
 *   - The strict parser THROWS an Error with the field name and element index
 *   for a malformed payload (not an object, missing field, type not number).
 *   Silent filtering at the parser level is FORBIDDEN.
 *   - Values outside the geographic domain (lat outside [-90, 90], lon
 *   outside [-180, 180], or NaN/Infinity) are legitimately invalid data:
 *   skipped from the distribution and counted in invalidPairs.
 *
 * Output semantics: an empty array still returns all six bands with count 0
 * (a histogram, not a scalar null), without throwing.
 */

/** One pair of origin and destination location points in degrees. */
export interface MigrationDistancePair {
  originLat: number
  originLon: number
  destLat: number
  destLon: number
}

/** Band keys ordered per the contract; stable output shape. */
export const MIGRATION_DISTANCE_BANDS = [
  '0',
  '1-50',
  '51-200',
  '201-500',
  '501-1000',
  '1000+',
] as const

export type MigrationDistanceBand = (typeof MIGRATION_DISTANCE_BANDS)[number]

export type MigrationDistanceDistribution = Record<MigrationDistanceBand, number>

export interface MigrationDistanceResult {
  bands: MigrationDistanceDistribution
  validPairs: number
  invalidPairs: number
}

/** Contract earth radius, in km. */
const EARTH_RADIUS_KM = 6371

function emptyDistribution(): MigrationDistanceDistribution {
  return {
    '0': 0,
    '1-50': 0,
    '51-200': 0,
    '201-500': 0,
    '501-1000': 0,
    '1000+': 0,
  }
}

/** Haversine km for two points in degrees, rounded to the nearest integer. */
export function haversineKmRounded(
  originLat: number,
  originLon: number,
  destLat: number,
  destLon: number,
): number {
  const toRad = Math.PI / 180
  const lat1 = originLat * toRad
  const lat2 = destLat * toRad
  const dLat = (destLat - originLat) * toRad
  const dLon = (destLon - originLon) * toRad
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(EARTH_RADIUS_KM * c)
}

/** Band for an integer km distance; left bound inclusive, right bound exclusive. */
function bandForKm(km: number): MigrationDistanceBand {
  if (km <= 0) return '0'
  if (km <= 50) return '1-50'
  if (km <= 200) return '51-200'
  if (km <= 500) return '201-500'
  if (km <= 1000) return '501-1000'
  return '1000+'
}

/** Valid geographic domain; NaN/Infinity automatically fails here. */
function isFiniteCoordinate(lat: number, lon: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false
  if (lat < -90 || lat > 90) return false
  if (lon < -180 || lon > 180) return false
  return true
}

/**
 * Migration distance distribution from coordinate pairs already validated by
 * the parser. Domain-invalid pairs are counted in invalidPairs, they do not
 * enter bands. Deterministic: iteration by index order, with no sort and no
 * parallelism.
 */
export function computeMigrationDistanceDistribution(
  pairs: MigrationDistancePair[],
): MigrationDistanceResult {
  const bands = emptyDistribution()
  let validPairs = 0
  let invalidPairs = 0
  for (const pair of pairs) {
    if (
      !isFiniteCoordinate(pair.originLat, pair.originLon) ||
      !isFiniteCoordinate(pair.destLat, pair.destLon)
    ) {
      invalidPairs += 1
      continue
    }
    const km = haversineKmRounded(pair.originLat, pair.originLon, pair.destLat, pair.destLon)
    bands[bandForKm(km)] += 1
    validPairs += 1
  }
  return { bands, validPairs, invalidPairs }
}

/** Validate one pair; throw an Error with the index and field. */
function assertPair(raw: unknown, index: number): MigrationDistancePair {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(`migration distance pair[${index}]: not an object`)
  }
  const record = raw as Record<string, unknown>
  const fields = ['originLat', 'originLon', 'destLat', 'destLon'] as const
  for (const field of fields) {
    if (!(field in record)) {
      throw new Error(`migration distance pair[${index}].${field}: missing`)
    }
    if (typeof record[field] !== 'number') {
      throw new Error(`migration distance pair[${index}].${field}: not a number`)
    }
  }
  return {
    originLat: record.originLat as number,
    originLon: record.originLon as number,
    destLat: record.destLat as number,
    destLon: record.destLon as number,
  }
}

/**
 * Strict parser for the location pair payload (pattern v308/v318). Throws an
 * Error on a malformed shape with the index and field name; WITHOUT a silent
 * filter. Out-of-domain values are passed through: the invalid judgement
 * happens in the compute layer, not the parser.
 */
export function parseMigrationDistancePairs(raw: unknown): MigrationDistancePair[] {
  if (!Array.isArray(raw)) {
    throw new Error('migration distance pairs: payload is not an array')
  }
  return raw.map((item, index) => assertPair(item, index))
}
