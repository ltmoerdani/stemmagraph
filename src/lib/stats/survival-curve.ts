/**
 * Birth cohort survival curve (v307 phase i): pure module for the survival
 * curve per birth decade, demographic series pillar of VISION-stemmagraph.
 * Anchor: magicsunday/webtrees-statistics Life span tab. No server/ imports,
 * no prisma, no fetch, no network: a pure transformation of the member array
 * into numbers.
 *
 * Contract: computeSurvivalCurve(members, opts?) groups members per birth
 * decade (key "1970s", default). opts.cohortDecade false merges all members
 * into one "all" cohort. A cohort without members does not enter the output;
 * decade ASC; age grid ASC.
 *
 * Survival semantics at age mark A (whole years anniversary-aware, pattern
 * v301: without a birthday in that year the age does not advance):
 *   died before age A = not alive at A;
 *   living, or died at or after age A = alive at A.
 *
 * Honest methodology note (right censored): members still living count as
 * alive at EVERY grid point. The data does not say whether they will later
 * reach the highest age of another cohort, so the survival fraction may be
 * overestimated at high ages. This choice is consistent with the Life span
 * anchor and the reality of genealogy data that has no death date for living
 * members.
 *
 * Strict YYYY-MM-DD parsing pattern v301: a calendar-invalid date (including
 * leap years) or a wrong format THROWS an Error. A deathDate before birthDate
 * is DROPPED from the cohort (pattern v310).
 *
 * Deterministic: no randomness, no system clock on the data path. Count
 * aggregation per decade key so input order does not affect the output.
 * survivalFraction is rounded to 2 decimals.
 */

export interface SurvivalMember {
  birthDate: string
  deathDate: string | null
}

export interface SurvivalPoint {
  age: number
  aliveCount: number
  survivalFraction: number
}

export interface SurvivalCohortResult {
  decade: string
  cohortSize: number
  survivorsAtAges: SurvivalPoint[]
}

export interface SurvivalCurveOptions {
  /** true (default): a cohort per birth decade ("1970s"). false: one "all" cohort. */
  cohortDecade?: boolean
}

interface ParsedDate {
  iso: string
  year: number
  month: number
  day: number
  serial: number
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/** Fixed age mark grid: 0 to 100 step 10 (11 points). */
export const SURVIVAL_AGES: readonly number[] = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]

const SINGLE_COHORT_KEY = 'all'

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (month === 2 && isLeapYear(year)) return 29
  return lengths[month - 1]
}

function parseStrictIsoDate(raw: string, field: 'birthDate' | 'deathDate'): ParsedDate {
  if (typeof raw !== 'string' || !DATE_PATTERN.test(raw)) {
    throw new Error(`Invalid ${field} format: ${JSON.stringify(raw)}, expected strict YYYY-MM-DD`)
  }
  const year = Number(raw.slice(0, 4))
  const month = Number(raw.slice(5, 7))
  const day = Number(raw.slice(8, 10))
  const monthValid = month >= 1 && month <= 12
  const dayValid = day >= 1 && day <= daysInMonth(year, month)
  if (!monthValid || !dayValid) {
    throw new Error(`Invalid calendar ${field}: ${raw}`)
  }
  const serial = Date.UTC(year, month - 1, day)
  return { iso: raw, year, month, day, serial }
}

/** Full age anniversary-aware: without a birthday in that year the age does not advance (pattern v301). */
function wholeYearsAt(birth: ParsedDate, at: ParsedDate): number {
  const years = at.year - birth.year
  const reachedAnniversary =
    at.month > birth.month || (at.month === birth.month && at.day >= birth.day)
  return reachedAnniversary ? years : years - 1
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

interface CohortEntry {
  decadeStart: number
  ageAtDeath: number | null
}

export function computeSurvivalCurve(
  members: SurvivalMember[],
  opts?: SurvivalCurveOptions,
): SurvivalCohortResult[] {
  const groupByDecade = opts?.cohortDecade !== false

  const entries: CohortEntry[] = []
  for (const member of members) {
    const birth = parseStrictIsoDate(member.birthDate, 'birthDate')
    const decadeStart = Math.floor(birth.year / 10) * 10
    if (member.deathDate === null || member.deathDate === undefined) {
      entries.push({ decadeStart, ageAtDeath: null })
      continue
    }
    const death = parseStrictIsoDate(member.deathDate, 'deathDate')
    if (death.serial < birth.serial) {
      continue
    }
    entries.push({ decadeStart, ageAtDeath: wholeYearsAt(birth, death) })
  }

  const grouped = new Map<number | typeof SINGLE_COHORT_KEY, Array<number | null>>()
  for (const entry of entries) {
    const key = groupByDecade ? entry.decadeStart : SINGLE_COHORT_KEY
    let cohort = grouped.get(key)
    if (!cohort) {
      cohort = []
      grouped.set(key, cohort)
    }
    cohort.push(entry.ageAtDeath)
  }

  const cohortKeys = [...grouped.keys()].sort((a, b) => {
    if (typeof a === 'string' || typeof b === 'string') return 0
    return a - b
  })

  const results: SurvivalCohortResult[] = []
  for (const key of cohortKeys) {
    const cohort = grouped.get(key) ?? []
    const cohortSize = cohort.length
    if (cohortSize === 0) {
      continue
    }
    const survivorsAtAges: SurvivalPoint[] = SURVIVAL_AGES.map(age => {
      // Elements of cohort are of type number | null so TS picks the reduce
      // overload with a number | null accumulator; the explicit generic forces
      // a number accumulator (the counter always starts at 0).
      const aliveCount = cohort.reduce<number>(
        (count, ageAtDeath) =>
          ageAtDeath === null || ageAtDeath >= age ? count + 1 : count,
        0,
      )
      return { age, aliveCount, survivalFraction: round2(aliveCount / cohortSize) }
    })
    results.push({
      decade: typeof key === 'string' ? key : `${key}s`,
      cohortSize,
      survivorsAtAges,
    })
  }

  return results
}
