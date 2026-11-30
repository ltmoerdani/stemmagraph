/**
 * Births by month (v339 phase i): pure module for birth aggregation per
 * calendar month plus identification of the peak birth month, tree statistics
 * pillar of VISION-stemmagraph. Anchor: magicsunday/webtrees-statistics
 * getBirthsByMonth (line 381,
 * translateMonthKeys(eventRepository->eventsByMonth('BIRT'))), the symmetric
 * counterpart of death-seasonality v312 (getDeathsByMonth line 422). Pattern
 * reference, not a code copy. No server/ imports, no prisma, no fetch: a pure
 * transformation of an entry array into numbers.
 *
 * Contract: computeBirthsByMonth(entries) accepts a list of { birthDate:
 * string } entries (dated-only) and produces:
 *   birthsByMonth: 12 numbers, index 0 = January through 11 = December;
 *   total: sum of all counted births;
 *   peakMonth: index of the month with the highest count, ties pick the
 *   smallest index; peakCount: the count in that month; both are NULL when
 *   total is 0 (anchor nullable pattern).
 *
 * Strict indexed parsing pattern v338 (prefix births-by-month): input not an
 * array, entry not an object, birthDate missing or not a string, format not
 * YYYY-MM-DD, month outside 1 to 12, or a calendar-invalid date (including 29
 * Feb in a non-leap year) THROW an indexed Error instead of being silently
 * filtered (QA correction precedent v308). A BCE or non-Gregorian date that
 * fails to parse also throws an Error with an explicit message; full support
 * is outside the scope of phase i.
 *
 * Deterministic: no randomness, no system clock on the data path.
 * Accumulation happens per month index so input order does not affect the
 * output.
 */

export interface BirthsByMonthRecord {
  birthDate: string
}

export interface BirthsByMonthResult {
  birthsByMonth: number[]
  total: number
  peakMonth: number | null
  peakCount: number | null
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ERROR_PREFIX = 'births-by-month'

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (month === 2 && isLeapYear(year)) return 29
  return lengths[month - 1]
}

function parseStrictIsoDateMonth(raw: unknown, index: number): number {
  if (typeof raw !== 'string') {
    throw new Error(
      `${ERROR_PREFIX}: entry at index ${index} birthDate must be a string`,
    )
  }
  if (!DATE_PATTERN.test(raw)) {
    throw new Error(
      `${ERROR_PREFIX}: entry at index ${index} birthDate format is not YYYY-MM-DD`,
    )
  }
  const year = Number(raw.slice(0, 4))
  const month = Number(raw.slice(5, 7))
  const day = Number(raw.slice(8, 10))
  if (month < 1 || month > 12) {
    throw new Error(
      `${ERROR_PREFIX}: entry at index ${index} birthDate month out of range 1..12`,
    )
  }
  if (day < 1 || day > daysInMonth(year, month)) {
    throw new Error(
      `${ERROR_PREFIX}: entry at index ${index} birthDate is not a valid calendar date`,
    )
  }
  return month
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function computeBirthsByMonth(entries: unknown): BirthsByMonthResult {
  if (!Array.isArray(entries)) {
    throw new Error(`${ERROR_PREFIX}: input must be an array`)
  }

  const birthsByMonth: number[] = new Array<number>(12).fill(0)
  for (let index = 0; index < entries.length; index += 1) {
    const entry: unknown = entries[index]
    if (!isRecord(entry)) {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} must be an object`)
    }
    const month = parseStrictIsoDateMonth(entry.birthDate, index)
    birthsByMonth[month - 1] += 1
  }

  const total = birthsByMonth.reduce((sum, count) => sum + count, 0)

  let peakMonth: number | null = null
  let peakCount: number | null = null
  if (total > 0) {
    let bestIndex = 0
    for (let i = 1; i < birthsByMonth.length; i += 1) {
      if (birthsByMonth[i] > birthsByMonth[bestIndex]) bestIndex = i
    }
    peakMonth = bestIndex
    peakCount = birthsByMonth[bestIndex]
  }

  return { birthsByMonth, total, peakMonth, peakCount }
}
