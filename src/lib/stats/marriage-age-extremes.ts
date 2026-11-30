/**
 * Marriage age extremes (v362 phase i): pure module for finding the youngest
 * and oldest spouses at marriage per sex. Anchor:
 * magicsunday/webtrees-statistics wt_statistic.php line 754 getTreeRecords(),
 * slots youngestSpouseAtMarriageRecord('M'),
 * youngestSpouseAtMarriageRecord('F'), oldestSpouseAtMarriageRecord('M'),
 * oldestSpouseAtMarriageRecord('F') from MarriageRepository.
 *
 * DEFINITION: marriage age = full years (completed years, floor) between the
 * birth date and the MARR date, the fullYears pattern of living-stats.ts v267
 * (anniversary not yet passed: minus 1). Sibling of marriage-age.ts (v280)
 * and marriage-duration.ts (v331).
 *
 * Filtering PER SPOUSE (not per pair):
 *   - The spouse's birth date is missing (null) or not fully EXACT (y, m, d;
 *   month 1-12, day 1-31): the spouse is skipped.
 *   - The pair's MARR date is missing or not fully EXACT: both spouses of
 *   that pair are skipped.
 *   - Negative age (born after marrying): the spouse is skipped.
 *   - A spouse failing validation does not invalidate its partner; the other
 *   spouse of the same pair is still evaluated independently.
 *   - A sex other than 'M' or 'F' enters no quadrant.
 *
 * Semantics per record: one person with many marriages becomes a separate
 * candidate in each marriage and may win in more than one entry.
 * Deterministic tie-break: the optimal age wins, then pairId ascending, then
 * xref ascending. The input is processed in ascending pairId order so input
 * order does not change the result.
 *
 * Output four quadrants youngest/oldest for M and F. A quadrant without a
 * valid candidate = null (null-guard pattern v267/v280). validSpouseCount per
 * sex counts the M and F spouses that pass all validation.
 *
 * Purely deterministic: no I/O, no Date.now, no random, 0 em dashes.
 */

/** Structured date in the style of the PartialDate column (the relevant subset). */
export interface MarriageAgeExtremesDate {
  /**
   * "EXACT" for a definite date; any other kind (ABOUT, RANGE, EST, etc)
   *   excludes the owner of that date from the candidates.
   */
  dateKind: string
  yearStart: number | null
  monthStart: number | null
  dayStart: number | null
}

export interface MarriageAgeExtremesSpouse {
  id: string
  sex: string
  birthDate: MarriageAgeExtremesDate | null
}

export interface MarriageAgeExtremesPair {
  pairId: string
  spouseA: MarriageAgeExtremesSpouse
  spouseB: MarriageAgeExtremesSpouse
  marriageDate: MarriageAgeExtremesDate | null
}

/** One quadrant entry: a person (xref) in a particular marriage. */
export interface MarriageAgeExtremeEntry {
  xref: string
  pairId: string
  age: number
}

export interface MarriageAgeExtremesResult {
  /** Youngest marriage of sex M; null when there is no valid candidate. */
  youngestMale: MarriageAgeExtremeEntry | null
  /** Oldest marriage of sex M; null when there is no valid candidate. */
  oldestMale: MarriageAgeExtremeEntry | null
  /** Youngest marriage of sex F; null when there is no valid candidate. */
  youngestFemale: MarriageAgeExtremeEntry | null
  /** Oldest marriage of sex F; null when there is no valid candidate. */
  oldestFemale: MarriageAgeExtremeEntry | null
  /** Number of M and F spouses that pass all validation. */
  validSpouseCount: { male: number; female: number }
}

interface Ymd {
  y: number
  m: number
  d: number
}

interface Candidate extends MarriageAgeExtremeEntry {
  sex: 'M' | 'F'
}

/** EXACT date with complete calendar components and within a plausible range. */
function exactYmd(date: MarriageAgeExtremesDate | null): Ymd | null {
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

/** The candidate is younger in age; tie: pairId then xref ascending. */
function betterYoungest(a: Candidate, b: Candidate): Candidate {
  if (a.age !== b.age) return a.age < b.age ? a : b
  if (a.pairId !== b.pairId) return a.pairId < b.pairId ? a : b
  return a.xref <= b.xref ? a : b
}

/** The candidate is older in age; tie: pairId then xref ascending. */
function betterOldest(a: Candidate, b: Candidate): Candidate {
  if (a.age !== b.age) return a.age > b.age ? a : b
  if (a.pairId !== b.pairId) return a.pairId < b.pairId ? a : b
  return a.xref <= b.xref ? a : b
}

/** Set of valid candidates; the input is processed sorted by pairId ascending. */
function collectCandidates(pairs: MarriageAgeExtremesPair[]): {
  candidates: Candidate[]
  counts: { male: number; female: number }
} {
  const sorted = [...pairs].sort((a, b) =>
    a.pairId < b.pairId ? -1 : a.pairId > b.pairId ? 1 : 0,
  )
  const candidates: Candidate[] = []
  const counts = { male: 0, female: 0 }

  for (const pair of sorted) {
    const marriage = exactYmd(pair.marriageDate)
    if (marriage === null) continue
    for (const spouse of [pair.spouseA, pair.spouseB]) {
      const birth = exactYmd(spouse.birthDate)
      if (birth === null) continue
      const age = fullYears(birth, marriage)
      if (age < 0) continue
      if (spouse.sex !== 'M' && spouse.sex !== 'F') continue
      if (spouse.sex === 'M') counts.male += 1
      else counts.female += 1
      candidates.push({ xref: spouse.id, pairId: pair.pairId, age, sex: spouse.sex })
    }
  }
  return { candidates, counts }
}

function toEntry(c: Candidate): MarriageAgeExtremeEntry {
  return { xref: c.xref, pairId: c.pairId, age: c.age }
}

/** Four quadrants of extreme marriage age per sex plus the valid spouse count. */
export function computeMarriageAgeExtremes(
  pairs: MarriageAgeExtremesPair[],
): MarriageAgeExtremesResult {
  const { candidates, counts } = collectCandidates(pairs)

  let youngestM: Candidate | null = null
  let oldestM: Candidate | null = null
  let youngestF: Candidate | null = null
  let oldestF: Candidate | null = null

  for (const c of candidates) {
    if (c.sex === 'M') {
      youngestM = youngestM === null ? c : betterYoungest(youngestM, c)
      oldestM = oldestM === null ? c : betterOldest(oldestM, c)
    } else {
      youngestF = youngestF === null ? c : betterYoungest(youngestF, c)
      oldestF = oldestF === null ? c : betterOldest(oldestF, c)
    }
  }

  return {
    youngestMale: youngestM === null ? null : toEntry(youngestM),
    oldestMale: oldestM === null ? null : toEntry(oldestM),
    youngestFemale: youngestF === null ? null : toEntry(youngestF),
    oldestFemale: oldestF === null ? null : toEntry(oldestF),
    validSpouseCount: counts,
  }
}
