/**
 * Place dispersion summary (v372 phase i): pure module for the dispersion of
 * distinct PLAC value counts per person, Places statistics pillar of
 * VISION-stemmagraph. Anchor: wt_statistic.php line 589 dispersionSummary()
 * delegating to PlaceDispersionRepository::dispersionSummary(), returns
 * PlaceDispersionSummary { average, sampled, distribution }. Pattern
 * reference, not a code copy.
 *
 * Contract: computePlaceDispersionSummary(entries) accepts a list with ONE
 * entry per person { personId: string; places: string[] }. places is the
 * collection of level-1 PLAC values from every event of that person (GEDCOM
 * parsing is not in scope for this module).
 *
 * Normalization per person: every value is trimmed; an empty or
 * whitespace-only string is legitimately skipped (not an error, consistent
 * with the empty-value skip behaviour of the PHP repository); dedupe is
 * case-sensitive via a Set (Berlin and berlin count as two, an anchor
 * decision that prefers the simple and predictable result). distinct = 0
 * means a person with no valid place: VALID, excluded from sampled,
 * totalPlaces, and distribution without pulling the average toward zero, not
 * an error.
 *
 * Output:
 *   average: totalPlaces / sampled rounded to 2 decimals (pattern v370/v371);
 *   sampled 0 yields 0;
 *   sampled: number of people with distinct >= 1;
 *   totalPlaces: sum of distinct across sampled people;
 *   distribution: always holds the five keys '1', '2', '3', '4', '5+' with
 *   count 0 as a base so the axis stays continuous (anchor pre-seed pattern);
 *   distinct >= 5 goes into '5+', otherwise the key string(distinct).
 *
 * Strict indexed parsing pattern v339/v344/v346/v371 (prefix
 * place-dispersion-summary): records not an array, entry not an object,
 * personId not a string, personId an empty string, places not an array, or a
 * places element that is not a string all THROW an indexed Error instead of
 * being silently filtered. Duplicate personId across entries is NOT deduped:
 * every entry counts as a separate sample, consistent with decision v371.
 *
 * Deterministic with respect to input order; no server/ imports, no prisma,
 * no fetch, no Date, no I/O: a pure transformation of an array into numbers.
 */

/** One entry per person: all level-1 PLAC values owned by that person. */
export interface PlaceEntry {
  personId: string
  places: string[]
}

/** Summary of the dispersion of distinct place counts per person. */
export interface PlaceDispersionSummaryResult {
  average: number
  sampled: number
  totalPlaces: number
  distribution: Record<string, number>
}

const ERROR_PREFIX = 'place-dispersion-summary'
const MAX_DISTINCT_BUCKET = 5

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function computePlaceDispersionSummary(
  records: unknown,
): PlaceDispersionSummaryResult {
  if (!Array.isArray(records)) {
    throw new Error(`${ERROR_PREFIX}: input must be an array`)
  }

  const distribution: Record<string, number> = {
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5+': 0,
  }

  let sampled = 0
  let totalPlaces = 0

  for (let index = 0; index < records.length; index += 1) {
    const entry: unknown = records[index]
    if (!isRecord(entry)) {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} must be an object`)
    }

    const rawPersonId: unknown = entry.personId
    if (typeof rawPersonId !== 'string') {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} personId must be a string`)
    }
    if (rawPersonId === '') {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} personId must not be an empty string`)
    }

    const rawPlaces: unknown = entry.places
    if (!Array.isArray(rawPlaces)) {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} places must be an array`)
    }

    const uniquePlaces = new Set<string>()
    for (let pIndex = 0; pIndex < rawPlaces.length; pIndex += 1) {
      const rawPlace: unknown = rawPlaces[pIndex]
      if (typeof rawPlace !== 'string') {
        throw new Error(
          `${ERROR_PREFIX}: entry at index ${index} places element at index ${pIndex} must be a string`,
        )
      }

      const place = rawPlace.trim()
      if (place === '') {
        continue
      }

      uniquePlaces.add(place)
    }

    const distinct = uniquePlaces.size
    if (distinct === 0) {
      continue
    }

    sampled += 1
    totalPlaces += distinct

    const bucket = distinct >= MAX_DISTINCT_BUCKET ? '5+' : String(distinct)
    distribution[bucket] += 1
  }

  const average = sampled === 0 ? 0 : round2(totalPlaces / sampled)

  return { average, sampled, totalPlaces, distribution }
}
