/**
 * Death seasonality (v312 phase i): pure module for death aggregation per
 * calendar month plus a winter death-peak score, tree statistics pillar of
 * VISION-stemmagraph. Anchor: magicsunday/webtrees-statistics
 * getDeathsByMonth (line 422) and getDeathWinterPeakScore (line 564,
 * nullable). Pattern reference, not a code copy. No server/ imports, no
 * prisma, no fetch: a pure transformation of an entry array into numbers.
 *
 * Contract: computeDeathSeasonality(records) accepts a list of { deathDate:
 * string } entries and produces:
 *   deathsByMonth: 12 numbers, index 0 = January through 11 = December;
 *   total: sum of all counted deaths;
 *   winterPeakScore: share of deaths in Dec-Jan-Feb (northern hemisphere)
 *   divided by a uniform 0.25 baseline, so a 0.25 share = 1.0 neutral. A flat
 *   distribution across the 12 months, or a total of 0, yields NULL (anchor
 *   nullable), with no number.
 *
 * Strict YYYY-MM-DD parsing pattern v301 (PartialDate): a wrong format, a
 * month outside 1 to 12, or a calendar-invalid date (including leap years)
 * THROWS an Error instead of being silently filtered (QA correction precedent
 * v308). A BCE or non-Gregorian date that fails to parse also throws an Error
 * with an explicit message; full support is outside the scope of phase i.
 *
 * Deterministic: no randomness, no system clock on the data path.
 * Accumulation happens per month index so input order does not affect the
 * output. winterPeakScore is rounded to 4 decimals.
 */

export interface DeathRecord {
  deathDate: string
}

export interface DeathSeasonalityResult {
  deathsByMonth: number[]
  total: number
  winterPeakScore: number | null
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/** Uniform 3-month winter baseline out of 12 months. */
const WINTER_BASELINE = 0.25

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (month === 2 && isLeapYear(year)) return 29
  return lengths[month - 1]
}

function parseStrictIsoDate(raw: string): number {
  if (typeof raw !== 'string' || !DATE_PATTERN.test(raw)) {
    throw new Error(
      `Invalid deathDate format: ${JSON.stringify(raw)}, expected strict YYYY-MM-DD (BCE and non-Gregorian dates are out of scope)`,
    )
  }
  const year = Number(raw.slice(0, 4))
  const month = Number(raw.slice(5, 7))
  const day = Number(raw.slice(8, 10))
  const monthValid = month >= 1 && month <= 12
  const dayValid = day >= 1 && day <= daysInMonth(year, month)
  if (!monthValid || !dayValid) {
    throw new Error(`Invalid calendar deathDate: ${raw}`)
  }
  return month
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000
}

export function computeDeathSeasonality(
  records: readonly DeathRecord[],
): DeathSeasonalityResult {
  const deathsByMonth: number[] = new Array<number>(12).fill(0)
  for (const record of records) {
    const month = parseStrictIsoDate(record.deathDate)
    deathsByMonth[month - 1] += 1
  }

  const total = deathsByMonth.reduce((sum, count) => sum + count, 0)

  let winterPeakScore: number | null = null
  if (total > 0) {
    const isFlat = deathsByMonth.every(count => count === deathsByMonth[0])
    if (!isFlat) {
      const winterDeaths = deathsByMonth[11] + deathsByMonth[0] + deathsByMonth[1]
      winterPeakScore = round4(winterDeaths / total / WINTER_BASELINE)
    }
  }

  return { deathsByMonth, total, winterPeakScore }
}
