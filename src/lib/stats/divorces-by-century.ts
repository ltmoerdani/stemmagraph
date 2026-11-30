/**
 * Divorces by century (v347 phase i): pure module for the divorce
 * distribution per century, family statistics pillar of VISION-stemmagraph.
 * Anchor: Statistic.php getDivorcesByCentury() lines 913 to 916, delegating
 * to DivorceRepository::divorcesByCentury(), the distribution of families
 * with a divorce per century (Family tab). Symmetric with the
 * weddings-by-century v346 module (centuryStart string). Pattern reference,
 * not a code copy. No server/ imports, no prisma, no fetch: a pure
 * transformation of an array into numbers.
 *
 * Contract: computeDivorcesByCentury(records) accepts a list with ONE entry
 * per family { familyId: string; divorceDate: string | null }. A null
 * divorceDate means a family without a verified divorce date: VALID, counted
 * in undated, not an error. Century is computed as floor(year/100)*100, label
 * string '1500', '1600', etc.
 * Output:
 *   centuries: array { century, count } in ASC numeric order of centuryStart,
 *   only centuries with count >= 1 appear (an empty cohort does not enter the
 *   output, pattern v328);
 *   total: sum of count across all centuries;
 *   undated: count of null divorceDate.
 *
 * Strict indexed parsing pattern v339/v344/v346 (prefix divorces-by-century):
 * records not an array, entry not an object, familyId not a string, familyId
 * an empty string, divorceDate of the wrong type, format not YYYY-MM-DD,
 * month outside 1 to 12 (including 00 and 13), an invalid calendar date, or
 * 29 Feb in a non-leap year all THROW an indexed Error instead of being
 * silently filtered. Duplicate familyId across entries is NOT deduped: every
 * entry still counts, consistent with v344 v346.
 *
 * Deterministic: count accumulates per centuryStart in a Map then sorts in
 * ASC numeric order, so input order does not affect the output content. No
 * randomness, no system clock, no I/O on the data path.
 */

export interface DivorceRecord {
  familyId: string
  divorceDate: string | null
}

export interface DivorcesByCenturyResult {
  centuries: { century: string, count: number }[]
  total: number
  undated: number
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ERROR_PREFIX = 'divorces-by-century'

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (month === 2 && isLeapYear(year)) return 29
  return lengths[month - 1]
}

function parseStrictIsoDateYear(raw: unknown, entryIndex: number): number {
  const where = `entry at index ${entryIndex}`
  if (typeof raw !== 'string') {
    throw new Error(`${ERROR_PREFIX}: ${where} divorceDate must be a string or null`)
  }
  if (!DATE_PATTERN.test(raw)) {
    throw new Error(
      `${ERROR_PREFIX}: ${where} divorceDate format is not YYYY-MM-DD`,
    )
  }
  const year = Number(raw.slice(0, 4))
  const month = Number(raw.slice(5, 7))
  const day = Number(raw.slice(8, 10))
  if (month < 1 || month > 12) {
    throw new Error(
      `${ERROR_PREFIX}: ${where} divorceDate month out of range 1..12`,
    )
  }
  if (day < 1 || day > daysInMonth(year, month)) {
    throw new Error(
      `${ERROR_PREFIX}: ${where} divorceDate is not a valid calendar date`,
    )
  }
  return year
}

export function computeDivorcesByCentury(
  records: unknown,
): DivorcesByCenturyResult {
  if (!Array.isArray(records)) {
    throw new Error(`${ERROR_PREFIX}: input records must be an array`)
  }

  const counts = new Map<number, number>()
  let undated = 0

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
    if (record.familyId.length === 0) {
      throw new Error(
        `${ERROR_PREFIX}: entry at index ${index} familyId must not be an empty string`,
      )
    }
    if (record.divorceDate === null) {
      undated += 1
      return
    }
    const year = parseStrictIsoDateYear(record.divorceDate, index)
    const centuryStart = Math.floor(year / 100) * 100
    counts.set(centuryStart, (counts.get(centuryStart) ?? 0) + 1)
  })

  const centuries = [...counts.keys()]
    .sort((a, b) => a - b)
    .map((centuryStart) => ({
      century: String(centuryStart),
      count: counts.get(centuryStart) as number,
    }))

  const total = centuries.reduce((sum, item) => sum + item.count, 0)

  return { centuries, total, undated }
}
