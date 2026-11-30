/**
 * Survival cohort century (v328 phase i): pure module for the survival curve
 * per birth CENTURY cohort, demographic series pillar of VISION-stemmagraph.
 * Anchor: magicsunday/webtrees-statistics LifeSpanRepository line 856 (Life
 * span tab, curve per birth century). The cohort methodology follows the lx
 * tables of the Human Mortality Database. No server/ imports, no prisma, no
 * fetch, no network: a pure transformation of the member array into numbers.
 *
 * Contract: computeSurvivalCohortCentury(members) groups members per birth
 * century. Cohort keys "1800s", "1900s", etc from floor(birthYear/100)*100. A
 * small year (0000 to 0099) falls into the "0s" cohort; this floor rule also
 * holds as a lower bound should a negative BCE year ever be raised. A cohort
 * without members does not enter the output; century ASC; age grid ASC.
 *
 * Dynamic age grid per cohort: 0, 10, 20, ... multiples of 10 up to the
 * largest multiple of 10 still <= the cohort's maximum age (survival-curve.ts
 * pattern, except the upper bound follows the cohort). A cohort without any
 * death uses the single-point grid [0].
 *
 * Survival semantics at age mark A (whole years anniversary-aware, pattern
 * v301/v307: without a birthday in that year the age does not advance):
 *   died before age A = not alive at A;
 *   living, or died at or after age A = alive at A.
 *
 * Honest methodology note (right censored): members still living count as
 * alive at EVERY grid point. The data does not say whether they will later
 * reach an old age, so the survival fraction may be overestimated at high
 * ages. This choice is consistent with the Life span anchor and the reality
 * of genealogy data that has no death date for living members.
 *
 * Strict YYYY-MM-DD parsing pattern v301/v307: a wrong format or a
 * calendar-invalid date (including leap years, 1900-02-29 fails, 2000-02-29
 * is valid) THROWS an Error, WITHOUT a silent filter. A deathDate before
 * birthDate is DROPPED from the cohort (pattern v310).
 *
 * Purely deterministic: no randomness, no I/O, no system clock on the data
 * path. Count aggregation per century key so input order does not affect the
 * output. survivalFraction is rounded to 2 decimals; cohortSize is an
 * integer.
 */

export interface SurvivalCohortMember {
  birthDate: string
  deathDate: string | null
}

export interface SurvivalCenturyPoint {
  age: number
  aliveCount: number
  survivalFraction: number
}

export interface SurvivalCenturyCohort {
  century: string
  cohortSize: number
  survivorsAtAges: SurvivalCenturyPoint[]
}

interface ParsedDate {
  iso: string
  year: number
  month: number
  day: number
  serial: number
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/** Age grid step: multiples of 10 (survival-curve.ts pattern). */
const AGE_STEP = 10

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
  centuryStart: number
  ageAtDeath: number | null
}

export function computeSurvivalCohortCentury(
  members: SurvivalCohortMember[],
): SurvivalCenturyCohort[] {
  const entries: CohortEntry[] = []
  for (const member of members) {
    const birth = parseStrictIsoDate(member.birthDate, 'birthDate')
    const centuryStart = Math.floor(birth.year / 100) * 100
    if (member.deathDate === null || member.deathDate === undefined) {
      entries.push({ centuryStart, ageAtDeath: null })
      continue
    }
    const death = parseStrictIsoDate(member.deathDate, 'deathDate')
    if (death.serial < birth.serial) {
      continue
    }
    entries.push({ centuryStart, ageAtDeath: wholeYearsAt(birth, death) })
  }

  const grouped = new Map<number, Array<number | null>>()
  for (const entry of entries) {
    let cohort = grouped.get(entry.centuryStart)
    if (!cohort) {
      cohort = []
      grouped.set(entry.centuryStart, cohort)
    }
    cohort.push(entry.ageAtDeath)
  }

  const centuryKeys = [...grouped.keys()].sort((a, b) => a - b)

  const results: SurvivalCenturyCohort[] = []
  for (const key of centuryKeys) {
    const cohort = grouped.get(key) ?? []
    const cohortSize = cohort.length
    if (cohortSize === 0) {
      continue
    }
    let maxAgeAtDeath = 0
    for (const ageAtDeath of cohort) {
      if (ageAtDeath !== null && ageAtDeath > maxAgeAtDeath) {
        maxAgeAtDeath = ageAtDeath
      }
    }
    const topAge = Math.floor(maxAgeAtDeath / AGE_STEP) * AGE_STEP
    const survivorsAtAges: SurvivalCenturyPoint[] = []
    for (let age = 0; age <= topAge; age += AGE_STEP) {
      // Explicit generic: an element of type number | null makes the reduce
      // overload pick a number | null accumulator without this annotation.
      const aliveCount = cohort.reduce<number>(
        (count, ageAtDeath) =>
          ageAtDeath === null || ageAtDeath >= age ? count + 1 : count,
        0,
      )
      survivorsAtAges.push({ age, aliveCount, survivalFraction: round2(aliveCount / cohortSize) })
    }
    results.push({
      century: `${key}s`,
      cohortSize,
      survivorsAtAges,
    })
  }

  return results
}
