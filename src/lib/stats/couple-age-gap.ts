/**
 * Couple age-gap distribution (v318 phase i): pure module for the two-sided
 * histogram of the spouses' age difference, pillar 2 of VISION-stemmagraph.
 * Anchor: wt_statistic.php getCoupleAgeGapDistribution
 * (MarriageRepository::ageGapDistribution), two-way magnitude bands (left
 * husband older, right wife older). No server/ imports, no prisma, no fetch:
 * a pure transformation of a pair array into a histogram.
 *
 * DEFINITION: gap = absolute birth-year difference of the two spouses (fully
 * EXACT y+m+d, both years > 0). The same birth year goes into the equal field
 * of band '0-2', not left/right, so the shape {left,right,equal} is uniform
 * across all bands and phase iii UI consumers need no guard.
 *
 * Filtering PER PAIR (not per tree):
 *   - Either birthDate is null, or dateKind is not EXACT, or a y/m/d
 *   component is null: the pair is skipped.
 *   - Either yearStart <= 0: the pair is skipped (BCE domain guard).
 *
 * Output semantics: zero valid pairs still returns the 6-band object with
 * every count 0 (a histogram, not a scalar null).
 *
 * Strict parser (pattern v308): parseCoupleAgeGapPairs THROWS an Error with
 * the index and field name on a malformed payload, silent filtering is
 * FORBIDDEN.
 *
 * Deterministic: aggregation happens after sorting by pairId ascending so
 * input order does not change the result.
 */

/** Structured date in the style of the PartialDate column (the relevant subset). */
export interface CoupleAgeGapDate {
  /** "EXACT" for a definite date; any other kind excludes the pair. */
  dateKind: string
  yearStart: number | null
  monthStart: number | null
  dayStart: number | null
}

export interface CoupleAgeGapSpouse {
  id: string
  birthDate: CoupleAgeGapDate | null
}

export interface CoupleAgeGapPair {
  pairId: string
  spouseA: CoupleAgeGapSpouse
  spouseB: CoupleAgeGapSpouse
}

export interface CoupleAgeGapBucket {
  /** Pair where the husband (spouseA) was born EARLIER (older). */
  left: number
  /** Pair where the wife (spouseB) was born EARLIER (older). */
  right: number
  /** Pairs with exactly the same birth year; only filled in '0-2'. */
  equal: number
}

/** Band keys ordered per the contract; stable output shape. */
export const COUPLE_AGE_GAP_BANDS = [
  '0-2',
  '3-5',
  '6-10',
  '11-15',
  '16-20',
  '21+',
] as const

export type CoupleAgeGapBand = (typeof COUPLE_AGE_GAP_BANDS)[number]

export type CoupleAgeGapDistribution = Record<CoupleAgeGapBand, CoupleAgeGapBucket>

/** EXACT date with complete calendar components and year > 0. */
function exactBirthYear(date: CoupleAgeGapDate | null): number | null {
  if (date === null) return null
  if (date.dateKind !== 'EXACT') return null
  const { yearStart, monthStart, dayStart } = date
  if (yearStart === null || monthStart === null || dayStart === null) return null
  if (monthStart < 1 || monthStart > 12) return null
  if (dayStart < 1 || dayStart > 31) return null
  if (yearStart <= 0) return null
  return yearStart
}

/** Magnitude band for gap > 0 (equal is handled separately). */
function bandForGap(gap: number): CoupleAgeGapBand {
  if (gap <= 2) return '0-2'
  if (gap <= 5) return '3-5'
  if (gap <= 10) return '6-10'
  if (gap <= 15) return '11-15'
  if (gap <= 20) return '16-20'
  return '21+'
}

function emptyDistribution(): CoupleAgeGapDistribution {
  return {
    '0-2': { left: 0, right: 0, equal: 0 },
    '3-5': { left: 0, right: 0, equal: 0 },
    '6-10': { left: 0, right: 0, equal: 0 },
    '11-15': { left: 0, right: 0, equal: 0 },
    '16-20': { left: 0, right: 0, equal: 0 },
    '21+': { left: 0, right: 0, equal: 0 },
  }
}

/**
 * Two-sided histogram of the spouses' age difference. Deterministic: pairs
 * are processed in ascending pairId order.
 */
export function computeCoupleAgeGapDistribution(
  pairs: CoupleAgeGapPair[],
): CoupleAgeGapDistribution {
  const distribution = emptyDistribution()
  const sorted = [...pairs].sort((a, b) => (a.pairId < b.pairId ? -1 : a.pairId > b.pairId ? 1 : 0))
  for (const pair of sorted) {
    const yearA = exactBirthYear(pair.spouseA.birthDate)
    const yearB = exactBirthYear(pair.spouseB.birthDate)
    if (yearA === null || yearB === null) continue
    if (yearA === yearB) {
      distribution['0-2'].equal += 1
      continue
    }
    const gap = Math.abs(yearA - yearB)
    const band = bandForGap(gap)
    if (yearA < yearB) {
      distribution[band].left += 1
    } else {
      distribution[band].right += 1
    }
  }
  return distribution
}

/** Validate one pair; throw an Error with the index and field. */
function assertPair(raw: unknown, index: number): CoupleAgeGapPair {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(`couple age gap pair[${index}]: not an object`)
  }
  const record = raw as Record<string, unknown>
  if (typeof record.pairId !== 'string') {
    throw new Error(`couple age gap pair[${index}].pairId: missing or not a string`)
  }
  return {
    pairId: record.pairId,
    spouseA: assertSpouse(record.spouseA, index, 'spouseA'),
    spouseB: assertSpouse(record.spouseB, index, 'spouseB'),
  }
}

function assertSpouse(raw: unknown, index: number, role: string): CoupleAgeGapSpouse {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(`couple age gap pair[${index}].${role}: missing or not an object`)
  }
  const record = raw as Record<string, unknown>
  if (typeof record.id !== 'string') {
    throw new Error(`couple age gap pair[${index}].${role}.id: missing or not a string`)
  }
  const birthDate = record.birthDate
  if (birthDate === null) {
    return { id: record.id, birthDate: null }
  }
  if (typeof birthDate !== 'object') {
    throw new Error(`couple age gap pair[${index}].${role}.birthDate: not an object or null`)
  }
  const dateRecord = birthDate as Record<string, unknown>
  for (const field of ['dateKind', 'yearStart', 'monthStart', 'dayStart'] as const) {
    if (!(field in dateRecord)) {
      throw new Error(`couple age gap pair[${index}].${role}.birthDate.${field}: missing`)
    }
  }
  if (typeof dateRecord.dateKind !== 'string') {
    throw new Error(`couple age gap pair[${index}].${role}.birthDate.dateKind: not a string`)
  }
  for (const field of ['yearStart', 'monthStart', 'dayStart'] as const) {
    const value = dateRecord[field]
    if (value !== null && typeof value !== 'number') {
      throw new Error(`couple age gap pair[${index}].${role}.birthDate.${field}: must be a number or null`)
    }
  }
  return {
    id: record.id,
    birthDate: {
      dateKind: dateRecord.dateKind,
      yearStart: dateRecord.yearStart as number | null,
      monthStart: dateRecord.monthStart as number | null,
      dayStart: dateRecord.dayStart as number | null,
    },
  }
}

/**
 * Strict parser: accepts an array of objects or a JSON string holding an
 * array. A missing payload or wrong type THROWS an Error with the index and
 * field name (pattern v308), never a silent filter.
 */
export function parseCoupleAgeGapPairs(payload: unknown): CoupleAgeGapPair[] {
  let raw: unknown[]
  if (typeof payload === 'string') {
    const parsed: unknown = JSON.parse(payload)
    if (!Array.isArray(parsed)) {
      throw new Error('couple age gap: JSON payload is not an array')
    }
    raw = parsed
  } else {
    if (!Array.isArray(payload)) {
      throw new Error('couple age gap: payload is not an array')
    }
    raw = payload
  }
  return raw.map((item, index) => assertPair(item, index))
}
