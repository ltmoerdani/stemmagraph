/**
 * Marriages by decade (v364 phase i): pure module for the marriage
 * distribution per decade, family statistics pillar of VISION-stemmagraph.
 * Anchor: the webtrees statistics series for the marriage distribution per
 * period, a direct mirror of weddings-by-century v346 with decade buckets
 * (floor(year/10)*10) instead of centuries. Symmetric with the
 * births-by-decade module and the other per-decade statistics series. No
 * server/ imports, no prisma, no fetch: a pure transformation of an array
 * into numbers.
 *
 * Contract: computeMarriagesByDecades(records) accepts a list with ONE entry
 * per family { familyId: string; marriageDate: string | null }. A null
 * marriageDate means a family without a verified marriage date: VALID,
 * counted in undated, not an error. The decade is floor(year/10)*10, label
 * string '1950s', '1970s', etc.
 * Output:
 *   decades: array { decade, count } in ASC numeric order of decadeStart,
 *   only decades with count >= 1 appear (an empty cohort does not enter the
 *   output, pattern v328/v346);
 *   total: sum of count across all decades;
 *   undated: count of null marriageDate.
 *
 * Strict indexed parsing pattern v339/v344/v346 (prefix marriages-by-decade):
 * records not an array, entry not an object, familyId not a string, familyId
 * an empty string, marriageDate of the wrong type, format not YYYY-MM-DD,
 * month outside 1 to 12 (including 00 and 13), an invalid calendar date, or
 * 29 Feb in a non-leap year all THROW an indexed Error instead of being
 * silently filtered. Duplicate familyId across entries is NOT deduped: every
 * entry still counts, consistent with v344/v346.
 *
 * Deterministic: count accumulates per decadeStart in a Map then sorts in ASC
 * numeric order, so input order does not affect the output content. No
 * randomness, no system clock, no I/O on the data path.
 */

export interface MarriageRecord {
  familyId: string
  marriageDate: string | null
}

export interface MarriagesByDecadeResult {
  decades: { decade: string, count: number }[]
  total: number
  undated: number
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ERROR_PREFIX = 'marriages-by-decade'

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
    throw new Error(`${ERROR_PREFIX}: ${where} marriageDate must be a string or null`)
  }
  if (!DATE_PATTERN.test(raw)) {
    throw new Error(
      `${ERROR_PREFIX}: ${where} marriageDate format is not YYYY-MM-DD`,
    )
  }
  const year = Number(raw.slice(0, 4))
  const month = Number(raw.slice(5, 7))
  const day = Number(raw.slice(8, 10))
  if (month < 1 || month > 12) {
    throw new Error(
      `${ERROR_PREFIX}: ${where} marriageDate month out of range 1..12`,
    )
  }
  if (day < 1 || day > daysInMonth(year, month)) {
    throw new Error(
      `${ERROR_PREFIX}: ${where} marriageDate is not a valid calendar date`,
    )
  }
  return year
}

export function computeMarriagesByDecades(
  records: unknown,
): MarriagesByDecadeResult {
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
    if (record.marriageDate === null) {
      undated += 1
      return
    }
    const year = parseStrictIsoDateYear(record.marriageDate, index)
    const decadeStart = Math.floor(year / 10) * 10
    counts.set(decadeStart, (counts.get(decadeStart) ?? 0) + 1)
  })

  const decades = [...counts.keys()]
    .sort((a, b) => a - b)
    .map((decadeStart) => ({
      decade: `${decadeStart}s`,
      count: counts.get(decadeStart) as number,
    }))

  const total = decades.reduce((sum, item) => sum + item.count, 0)

  return { decades, total, undated }
}
