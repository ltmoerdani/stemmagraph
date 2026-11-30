/**
 * Mortality anomalies (v314 phase i): pure module for detecting years whose
 * death count deviates from the surrounding baseline via z-score, tree
 * statistics pillar of VISION-stemmagraph. Anchor:
 * magicsunday/webtrees-statistics getMortalityAnomalies (line 579,
 * zScoreThreshold 2.0, topN 10, delegating to lifeSpanRepository). Pattern
 * reference, not a code copy. No server/ imports, no prisma, no fetch: a pure
 * transformation of an entry array into numbers.
 *
 * Contract: computeMortalityAnomalies(persons, options?) accepts a list of { deathDate:
 * string | null } entries and produces a list of anomaly years { year,
 * deaths, mean, stdev, zScore } with mean, stdev, and zScore rounded to 2
 * decimals. The baseline uses the zero-filled range from the minimum to the
 * maximum death year (a year without deaths still counts), with the
 * POPULATION standard deviation (divisor N). A zero stdev or an empty range
 * yields an empty array, not NaN.
 *
 * Strict parsing pattern v312: a format that is not a valid YYYY-MM-DD, a
 * month or day outside the calendar (including leap years), the year 0000, or
 * a type other than string and null all THROW an Error instead of being
 * silently filtered (QA correction precedent v308). A person with a null
 * deathDate is ignored. A BCE or non-Gregorian date that fails to parse also
 * throws an Error with an explicit message.
 *
 * Deterministic: no randomness, no system clock on the data path.
 */

export interface MortalityPerson {
  deathDate: string | null
}

export interface MortalityAnomaly {
  year: number
  deaths: number
  mean: number
  stdev: number
  zScore: number
}

export interface MortalityAnomaliesOptions {
  zScoreThreshold?: number
  topN?: number
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (month === 2 && isLeapYear(year)) return 29
  return lengths[month - 1]
}

function parseDeathYear(raw: string): number {
  if (!DATE_PATTERN.test(raw)) {
    throw new Error(
      `Invalid deathDate format: ${JSON.stringify(raw)}, expected strict YYYY-MM-DD (BCE and non-Gregorian dates are out of scope)`,
    )
  }
  const year = Number(raw.slice(0, 4))
  const month = Number(raw.slice(5, 7))
  const day = Number(raw.slice(8, 10))
  const yearValid = year >= 1 && year <= 9999
  const monthValid = month >= 1 && month <= 12
  const dayValid = day >= 1 && day <= daysInMonth(year, month)
  if (!yearValid || !monthValid || !dayValid) {
    throw new Error(`Invalid calendar deathDate: ${raw}`)
  }
  return year
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function computeMortalityAnomalies(
  persons: readonly MortalityPerson[],
  options: MortalityAnomaliesOptions = {},
): MortalityAnomaly[] {
  const zScoreThreshold = options.zScoreThreshold ?? 2.0
  const topN = options.topN ?? 10

  const deathsByYear = new Map<number, number>()
  for (const person of persons) {
    if (person.deathDate === null) continue
    if (typeof person.deathDate !== 'string') {
      throw new Error(
        `Invalid deathDate type: ${typeof person.deathDate}, expected string or null`,
      )
    }
    const year = parseDeathYear(person.deathDate)
    deathsByYear.set(year, (deathsByYear.get(year) ?? 0) + 1)
  }

  if (deathsByYear.size === 0) return []

  const years = [...deathsByYear.keys()].sort((a, b) => a - b)
  const minYear = years[0]
  const maxYear = years[years.length - 1]

  const counts: number[] = []
  for (let year = minYear; year <= maxYear; year += 1) {
    counts.push(deathsByYear.get(year) ?? 0)
  }

  const n = counts.length
  const mean = counts.reduce((sum, count) => sum + count, 0) / n
  const variance =
    counts.reduce((sum, count) => sum + (count - mean) ** 2, 0) / n
  const stdev = Math.sqrt(variance)

  if (stdev === 0) return []

  const anomalies: Array<{ year: number; deaths: number; zScore: number }> = []
  for (let index = 0; index < n; index += 1) {
    const zScore = (counts[index] - mean) / stdev
    if (zScore >= zScoreThreshold) {
      anomalies.push({ year: minYear + index, deaths: counts[index], zScore })
    }
  }

  anomalies.sort((a, b) => {
    if (b.zScore !== a.zScore) return b.zScore - a.zScore
    return a.year - b.year
  })

  return anomalies.slice(0, topN).map(anomaly => ({
    year: anomaly.year,
    deaths: anomaly.deaths,
    mean: round2(mean),
    stdev: round2(stdev),
    zScore: round2(anomaly.zScore),
  }))
}
