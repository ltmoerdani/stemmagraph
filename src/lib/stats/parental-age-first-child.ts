/**
 * Parental age at first child distribution (v329 phase i): pure module for
 * the histogram of parental age at the birth of the first child, one series
 * per parent sex (father, mother). Anchor: wt_statistic.php lines 715-724
 * getTrimmedAgeAtFirstChildDistributions delegating to
 * ParenthoodRepository::ageAtFirstChildDistribution('M') and ('F') plus
 * HistogramTrim::dropCoZeroEnds.
 *
 * DEFINITION: age = anniversary-aware fullYears from the parent's birth date
 * to the child's birth date, only complete EXACT y+m+d dates (month 1-12, day
 * 1-31) are counted; negative age is dropped. First child per parent: the
 * child candidate with the earliest birth date, tie-break childId ascending;
 * one parent counts once even when it appears in many child records.
 *
 * 5-year bands labeled 'n-m' (0-4, 5-9, 10-14, etc). Leading and trailing
 * bands with count 0 are trimmed per HistogramTrim::dropCoZeroEnds semantics;
 * empty interior bands are KEPT. A series without data returns an empty bands
 * array.
 *
 * Strict parser (pattern couple-age-gap v318): parseFirstChildRecords THROWS
 * an indexed Error prefixed with parental-age-first-child on a malformed
 * payload; an invalid date is ignored per series, NOT thrown.
 *
 * Purely deterministic: no I/O, no Date.now, no random.
 */

/** Structured date in the style of the PartialDate column (the relevant subset). */
export interface FirstChildGedDate {
  /** "EXACT" for a definite date; any other kind excludes the pair. */
  dateKind: string
  yearStart: number | null
  monthStart: number | null
  dayStart: number | null
}

/** Parent reference: id must be a string, birthDate may be null. */
export interface ParentRef {
  id: string
  birthDate: FirstChildGedDate | null
}

/** Child record: childId required, father and mother nullable. */
export interface FirstChildRecord {
  childId: string
  birthDate: FirstChildGedDate | null
  father: ParentRef | null
  mother: ParentRef | null
}

/** One histogram band labeled 'n-m' plus the number of parents. */
export interface ParentalAgeBand {
  label: string
  count: number
}

/** One histogram series per parent sex. */
export interface ParentalAgeSeries {
  bands: ParentalAgeBand[]
  count: number
}

/** Full distribution: two independent series, father and mother. */
export interface ParentalAgeFirstChildDistribution {
  father: ParentalAgeSeries
  mother: ParentalAgeSeries
}

/** Simple calendar date produced by EXACT parsing. */
interface Ymd {
  y: number
  m: number
  d: number
}

/** Histogram band width in years (phase i contract). */
const BAND_SPAN = 5

/** Complete EXACT date; month 1-12, day 1-31, no null component. */
function exactYmd(date: FirstChildGedDate | null): { y: number; m: number; d: number } | null {
  if (date === null) return null
  if (date.dateKind !== 'EXACT') return null
  const { yearStart, monthStart, dayStart } = date
  if (yearStart === null || monthStart === null || dayStart === null) return null
  if (monthStart < 1 || monthStart > 12) return null
  if (dayStart < 1 || dayStart > 31) return null
  return { y: yearStart, m: monthStart, d: dayStart }
}

/** Full years of age between two calendar dates (pattern v267 v280). */
function fullYears(from: Ymd, to: Ymd): number {
  let age = to.y - from.y
  if (to.m < from.m || (to.m === from.m && to.d < from.d)) age -= 1
  return age
}

/** Compare two calendar dates; negative when a is earlier. */
function compareYmd(a: Ymd, b: Ymd): number {
  if (a.y !== b.y) return a.y - b.y
  if (a.m !== b.m) return a.m - b.m
  return a.d - b.d
}

/** The candidate chosen per parent: their age at the birth of the first child. */
interface FirstChildCandidate {
  age: number
  childYmd: Ymd
  childId: string
}

/**
 * First child per parent for one series: pick the child with the earliest
 * birth date, tie-break childId ascending; one parent one entry. Negative age
 * is dropped at the candidate level.
 */
function firstChildAges(
  records: FirstChildRecord[],
  side: 'father' | 'mother',
): Map<string, FirstChildCandidate> {
  const chosen = new Map<string, FirstChildCandidate>()
  for (const record of records) {
    const parent = record[side]
    if (parent === null) continue
    const parentYmd = exactYmd(parent.birthDate)
    if (parentYmd === null) continue
    const childYmd = exactYmd(record.birthDate)
    if (childYmd === null) continue
    const age = fullYears(parentYmd, childYmd)
    if (age < 0) continue
    const current = chosen.get(parent.id)
    if (current === undefined) {
      chosen.set(parent.id, { age, childYmd, childId: record.childId })
      continue
    }
    const earlier = compareYmd(childYmd, current.childYmd)
    if (earlier < 0 || (earlier === 0 && record.childId < current.childId)) {
      chosen.set(parent.id, { age, childYmd, childId: record.childId })
    }
  }
  return chosen
}

/**
 * Trim leading and trailing bands with count 0 per
 * HistogramTrim::dropCoZeroEnds semantics; empty interior bands are kept; an
 * empty series returns an empty array.
 */
function dropCoZeroEnds(bands: ParentalAgeBand[]): ParentalAgeBand[] {
  let first = -1
  let last = -1
  for (let i = 0; i < bands.length; i += 1) {
    if (bands[i].count > 0) {
      if (first === -1) first = i
      last = i
    }
  }
  if (first === -1) return []
  return bands.slice(first, last + 1)
}

/** 5-year band histogram from the candidates of one series, already trimmed. */
function buildSeries(candidates: Map<string, FirstChildCandidate>): ParentalAgeSeries {
  if (candidates.size === 0) {
    return { bands: [], count: 0 }
  }
  let maxAge = 0
  for (const candidate of candidates.values()) {
    if (candidate.age > maxAge) maxAge = candidate.age
  }
  const counts: number[] = new Array(Math.floor(maxAge / BAND_SPAN) + 1).fill(0)
  for (const candidate of candidates.values()) {
    counts[Math.floor(candidate.age / BAND_SPAN)] += 1
  }
  const bands: ParentalAgeBand[] = counts.map((count, index) => {
    const start = index * BAND_SPAN
    return { label: `${start}-${start + BAND_SPAN - 1}`, count }
  })
  return { bands: dropCoZeroEnds(bands), count: candidates.size }
}

/**
 * Parental age distribution at the birth of the first child: two independent
 * series, father and mother, deterministic from the input.
 */
export function computeParentalAgeFirstChildDistribution(
  records: FirstChildRecord[],
): ParentalAgeFirstChildDistribution {
  return {
    father: buildSeries(firstChildAges(records, 'father')),
    mother: buildSeries(firstChildAges(records, 'mother')),
  }
}

/** Validate one ParentRef; null is valid, a wrong type THROWS. */
function assertParent(raw: unknown, index: number, field: string): ParentRef | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw !== 'object') {
    throw new Error(`parental-age-first-child record[${index}].${field}: not an object or null`)
  }
  const ref = raw as Record<string, unknown>
  if (typeof ref.id !== 'string') {
    throw new Error(`parental-age-first-child record[${index}].${field}.id: missing or not a string`)
  }
  return { id: ref.id, birthDate: assertDate(ref.birthDate, index, `${field}.birthDate`) }
}

/** Validate one GedDate; null is valid, a malformed shape THROWS. */
function assertDate(raw: unknown, index: number, field: string): FirstChildGedDate | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw !== 'object') {
    throw new Error(`parental-age-first-child record[${index}].${field}: not an object or null`)
  }
  const date = raw as Record<string, unknown>
  for (const part of ['dateKind', 'yearStart', 'monthStart', 'dayStart'] as const) {
    if (!(part in date)) {
      throw new Error(`parental-age-first-child record[${index}].${field}.${part}: missing`)
    }
  }
  if (typeof date.dateKind !== 'string') {
    throw new Error(`parental-age-first-child record[${index}].${field}.dateKind: not a string`)
  }
  for (const part of ['yearStart', 'monthStart', 'dayStart'] as const) {
    const value = date[part]
    if (value !== null && typeof value !== 'number') {
      throw new Error(`parental-age-first-child record[${index}].${field}.${part}: must be a number or null`)
    }
  }
  return {
    dateKind: date.dateKind,
    yearStart: date.yearStart as number | null,
    monthStart: date.monthStart as number | null,
    dayStart: date.dayStart as number | null,
  }
}

/** Validate one indexed child record. */
function assertRecord(raw: unknown, index: number): FirstChildRecord {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(`parental-age-first-child record[${index}]: missing or not an object`)
  }
  const record = raw as Record<string, unknown>
  if (typeof record.childId !== 'string') {
    throw new Error(`parental-age-first-child record[${index}].childId: missing or not a string`)
  }
  return {
    childId: record.childId,
    birthDate: assertDate(record.birthDate, index, 'birthDate'),
    father: assertParent(record.father, index, 'father'),
    mother: assertParent(record.mother, index, 'mother'),
  }
}

/**
 * Strict parser (couple-age-gap pattern): accepts an array of objects or a
 * JSON string holding an array. A malformed payload THROWS an indexed Error
 * prefixed with parental-age-first-child, never a silent filter.
 */
export function parseFirstChildRecords(payload: unknown): FirstChildRecord[] {
  let raw: unknown[]
  if (typeof payload === 'string') {
    const parsed: unknown = JSON.parse(payload)
    if (!Array.isArray(parsed)) {
      throw new Error('parental-age-first-child: JSON payload is not an array')
    }
    raw = parsed
  } else {
    if (!Array.isArray(payload)) {
      throw new Error('parental-age-first-child: payload is not an array')
    }
    raw = payload
  }
  return raw.map((item, index) => assertRecord(item, index))
}
