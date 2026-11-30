/**
 * First children by month (v345 phase i): pure module for the birth-month
 * distribution of the first child in each family, tree statistics pillar of
 * VISION-stemmagraph. Anchor: wt_statistic.php lines 1052 to 1059
 * getFirstChildrenByMonth() delegating to
 * childrenRepository->firstChildrenByMonth(), the official anchor doc comment
 * "First-children by localised month name"; mirroring translateMonthKeys line
 * 1264: an absent month is zeroed via ?? 0. Pattern reference, not a code
 * copy. No server/ imports, no prisma, no fetch: a pure transformation of an
 * array into numbers.
 *
 * Contract: computeFirstChildrenByMonth(records) accepts a list with ONE
 * entry per child { familyId: string; child: { id: string; birthDate: string
 * } }; the module performs the first-child selection itself: within each
 * familyId the first child is the EARLIEST birthDate (an ISO YYYY-MM-DD
 * string sorts lexicographically for valid 4-digit-year Gregorian dates); an
 * identical birthDate tie within one family takes the first entry
 * encountered, the rest are ignored without error.
 * Output:
 *   firstChildrenByMonth: 12 numbers, index 0 January through 11 December, a
 *   month without first children is 0;
 *   total: number of counted first children, equal to familiesCounted (one
 *   per family);
 *   peakMonth: index of the month with the highest count, ties pick the
 *   smallest index, NULL when total is 0; peakCount is the count in that
 *   month, 0 when total is 0 (nullable pattern v339);
 *   familiesCounted: number of UNIQUE familyId contributing one first child.
 *
 * Strict indexed parsing pattern v339/v344 (prefix first-children-by-month):
 * records not an array, entry not an object, familyId not a string, child not
 * an object, id not a string, birthDate not a string, format not YYYY-MM-DD,
 * month outside 1 to 12 (including 00 and 13), an invalid calendar date, or
 * 29 Feb in a non-leap year all THROW an indexed Error instead of being
 * silently filtered.
 *
 * Deterministic: first children accumulate per family via a date comparison,
 * so the order of input records only affects which id wins an identical-date
 * tie, not the month distribution. No randomness, no system clock, no I/O on
 * the data path.
 */

export interface FirstChildrenRecord {
  familyId: string
  child: {
    id: string
    birthDate: string
  }
}

export interface FirstChildrenByMonthResult {
  firstChildrenByMonth: number[]
  total: number
  peakMonth: number | null
  peakCount: number
  familiesCounted: number
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ERROR_PREFIX = 'first-children-by-month'
const MONTH_COUNT = 12

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (month === 2 && isLeapYear(year)) return 29
  return lengths[month - 1]
}

function parseStrictIsoDateMonth(raw: unknown, entryIndex: number): number {
  const where = `entry at index ${entryIndex}`
  if (typeof raw !== 'string') {
    throw new Error(`${ERROR_PREFIX}: ${where} birthDate must be a string`)
  }
  if (!DATE_PATTERN.test(raw)) {
    throw new Error(
      `${ERROR_PREFIX}: ${where} birthDate format is not YYYY-MM-DD`,
    )
  }
  const year = Number(raw.slice(0, 4))
  const month = Number(raw.slice(5, 7))
  const day = Number(raw.slice(8, 10))
  if (month < 1 || month > MONTH_COUNT) {
    throw new Error(
      `${ERROR_PREFIX}: ${where} birthDate month out of range 1..12`,
    )
  }
  if (day < 1 || day > daysInMonth(year, month)) {
    throw new Error(
      `${ERROR_PREFIX}: ${where} birthDate is not a valid calendar date`,
    )
  }
  return month
}

export function computeFirstChildrenByMonth(
  records: unknown,
): FirstChildrenByMonthResult {
  if (!Array.isArray(records)) {
    throw new Error(`${ERROR_PREFIX}: input records must be an array`)
  }

  const firstByFamily = new Map<string, { id: string, birthDate: string }>()

  records.forEach((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} is not an object`)
    }
    const record = entry as Record<string, unknown>
    if (typeof record.familyId !== 'string') {
      throw new Error(
        `${ERROR_PREFIX}: entry at index ${index} familyId must be a string`,
      )
    }
    if (
      typeof record.child !== 'object' ||
      record.child === null ||
      Array.isArray(record.child)
    ) {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} child is not an object`)
    }
    const child = record.child as Record<string, unknown>
    if (typeof child.id !== 'string') {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} id must be a string`)
    }
    const birthDate = child.birthDate
    // Type guard before it is used as a string (the parse below only
    // validates the format, it does not narrow the source variable's type).
    if (typeof birthDate !== 'string') {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} birthDate must be a string`)
    }
    parseStrictIsoDateMonth(birthDate, index)

    const existing = firstByFamily.get(record.familyId)
    if (existing === undefined || birthDate < existing.birthDate) {
      firstByFamily.set(record.familyId, { id: child.id, birthDate })
    }
  })

  const firstChildrenByMonth = new Array<number>(MONTH_COUNT).fill(0)
  for (const first of firstByFamily.values()) {
    const month = Number(first.birthDate.slice(5, 7))
    firstChildrenByMonth[month - 1] += 1
  }

  let total = 0
  let peakMonth: number | null = null
  let peakCount = 0
  for (let month = 0; month < MONTH_COUNT; month += 1) {
    total += firstChildrenByMonth[month]
    if (firstChildrenByMonth[month] > peakCount) {
      peakCount = firstChildrenByMonth[month]
      peakMonth = month
    }
  }

  return {
    firstChildrenByMonth,
    total,
    peakMonth,
    peakCount,
    familiesCounted: firstByFamily.size,
  }
}
