/**
 * Average marriage age (v280 phase i): pure module for the mean marriage age,
 * pillar 2 of VISION-stemmagraph. Sibling of dependency-ratio.ts (v278). No
 * server/ imports, no prisma, no fetch, no network: a pure transformation of
 * a couple array into statistics or null.
 *
 * DEFINITION: marriage age = full years (completed years, floor) between the
 * birth date and the MARR date, the fullYears pattern of living-stats.ts v267
 * (anniversary not yet passed: minus 1). The mean is the sum of ages divided
 * by the number of valid couples.
 *
 * Precision: the full-precision mean is available in averageExact
 * (computeMarriageAgeStats); the main output of computeAverageMarriageAge is
 * rounded to 1 decimal via Math.round(x * 10) / 10 (pattern v267 v268).
 *
 * Filtering PER PAIR (not per tree):
 *   - Either side's birth date is missing (null) or not fully EXACT (y, m,
 *   d): the pair is skipped. A PartialDate with a dateKind other than EXACT
 *   (ABOUT/ABT, RANGE/BET, BEFORE/BEF, AFTER/AFT, EST) excludes that pair,
 *   the other pairs still count.
 *   - The MARR date is missing or not fully EXACT: the pair is skipped.
 *   - Negative age (born after marrying): the pair is skipped.
 *
 * Output semantics: an empty tree or no valid pair returns null (null-guard
 * pattern v267), not the number 0. The result is never negative because
 * negative ages are already filtered out.
 *
 * Deterministic: ages are processed in ascending pairId order so input order
 * does not change the result, including at the float level.
 */

/** Structured date in the style of the PartialDate column (the relevant subset). */
export interface MarriageAgeDate {
  /**
   * "EXACT" for a definite date; any other kind (ABOUT, RANGE, EST, etc)
   *   excludes the pair owning that date.
   */
  dateKind: string
  yearStart: number | null
  monthStart: number | null
  dayStart: number | null
}

export interface MarriageAgeSpouse {
  id: string
  birthDate: MarriageAgeDate | null
}

export interface MarriageAgePair {
  pairId: string
  spouseA: MarriageAgeSpouse
  spouseB: MarriageAgeSpouse
  marriageDate: MarriageAgeDate | null
}

export interface MarriageAgeStats {
  /** Number of valid couples that entered the computation. */
  count: number
  /** Mean marriage age without rounding; null when nothing is valid. */
  averageExact: number | null
  /** Mean rounded to 1 decimal; null when nothing is valid. */
  averageRounded: number | null
}

interface Ymd {
  y: number
  m: number
  d: number
}

/** EXACT date with complete calendar components and within a plausible range. */
function exactYmd(date: MarriageAgeDate | null): Ymd | null {
  if (date === null) return null
  if (date.dateKind !== 'EXACT') return null
  const { yearStart, monthStart, dayStart } = date
  if (yearStart === null || monthStart === null || dayStart === null) return null
  if (monthStart < 1 || monthStart > 12) return null
  if (dayStart < 1 || dayStart > 31) return null
  return { y: yearStart, m: monthStart, d: dayStart }
}

/** Full years of age between two calendar dates (pattern v267 living-stats). */
function fullYears(from: Ymd, to: Ymd): number {
  let age = to.y - from.y
  if (to.m < from.m || (to.m === from.m && to.d < from.d)) age -= 1
  return age
}

/** The collection of valid couples: sorted by ascending pairId for determinism. */
function validMarriageAges(pairs: MarriageAgePair[]): { pairId: string; age: number }[] {
  const valid: { pairId: string; age: number }[] = []
  for (const pair of pairs) {
    const birthA = exactYmd(pair.spouseA.birthDate)
    const birthB = exactYmd(pair.spouseB.birthDate)
    const marriage = exactYmd(pair.marriageDate)
    if (birthA === null || birthB === null || marriage === null) continue
    const age = fullYears(birthA, marriage)
    if (age < 0) continue
    valid.push({ pairId: pair.pairId, age })
  }
  valid.sort((a, b) => (a.pairId < b.pairId ? -1 : a.pairId > b.pairId ? 1 : 0))
  return valid
}

/** Full statistics: count, full-precision mean, 1-decimal mean. */
export function computeMarriageAgeStats(pairs: MarriageAgePair[]): MarriageAgeStats {
  const valid = validMarriageAges(pairs)
  if (valid.length === 0) {
    return { count: 0, averageExact: null, averageRounded: null }
  }
  let sum = 0
  for (const v of valid) sum += v.age
  const exact = sum / valid.length
  return {
    count: valid.length,
    averageExact: exact,
    averageRounded: Math.round(exact * 10) / 10,
  }
}

/** Mean marriage age rounded to 1 decimal; null when nothing is valid. */
export function computeAverageMarriageAge(pairs: MarriageAgePair[]): number | null {
  return computeMarriageAgeStats(pairs).averageRounded
}
