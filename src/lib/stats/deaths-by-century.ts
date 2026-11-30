/**
 * Deaths by century (v366 phase i): pure module for the death distribution
 * per century, demographic statistics pillar of VISION-stemmagraph. Anchor:
 * wt_statistic.php getDeathsByCentury() lines 430 to 433, delegating to
 * EventRepository::eventsByCentury('DEAT'), Life span tab. Symmetric with
 * divorces-by-century v347 and weddings-by-century v346 (centuryStart string,
 * undated counter). Pattern reference, not a code copy. No server/ imports,
 * no prisma, no fetch: a pure transformation of an array into numbers.
 *
 * Contract: computeDeathsByCentury(records) accepts a list with ONE entry per
 * person { personId: string; deathDate: string | null }. A null deathDate
 * means a person without a verified death date: VALID, counted in undated,
 * not an error. Century is computed as floor(year/100)*100, label string
 * '1500', '1600', etc.
 * Output:
 *   centuries: array { century, count } in ASC numeric order of centuryStart,
 *   only centuries with count >= 1 appear (an empty cohort does not enter the
 *   output, pattern v328);
 *   total: sum of count across all centuries;
 *   undated: count of null deathDate.
 *
 * Strict indexed parsing pattern v339/v346/v365 (message prefix
 * deaths-by-century:): records not an array, entry not an object, personId
 * not a string, personId an empty string, deathDate a type other than string
 * and null, format not YYYY-MM-DD, month outside 1 to 12 (including 00 and
 * 13), an invalid calendar date, or 29 Feb in a non-leap year all THROW a
 * prefixed Error instead of being silently filtered. 29 Feb in a leap year
 * (2000-02-29) is VALID. Duplicate personId across entries is NOT deduped:
 * every entry still counts, consistent with v344 v346.
 *
 * Deterministic: count accumulates per centuryStart in a Map then sorts in
 * ASC numeric order, so input order does not affect the output content. No
 * randomness, no system clock, no I/O on the data path.
 */

export interface DeathRecord {
  personId: string
  deathDate: string | null
}

export interface DeathsByCenturyResult {
  centuries: { century: string, count: number }[]
  total: number
  undated: number
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ERROR_PREFIX = 'deaths-by-century'

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (month === 2 && isLeapYear(year)) return 29
  return lengths[month - 1]
}

/**
 * Validate one death date and return centuryStart. Throws a prefixed
 * deaths-by-century: Error for any format or calendar contract violation.
 */
function centuryStartOf(deathDate: string): number {
  const match = DATE_PATTERN.exec(deathDate)

  if (match === null) {
    throw new Error(`${ERROR_PREFIX}: date format must be YYYY-MM-DD`)
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])

  if (month < 1 || month > 12) {
    throw new Error(`${ERROR_PREFIX}: month must be 1 to 12`)
  }

  if (day < 1 || day > daysInMonth(year, month)) {
    throw new Error(`${ERROR_PREFIX}: date is not a valid calendar date`)
  }

  return Math.floor(year / 100) * 100
}

/**
 * Aggregate the death distribution per century from a one-entry-per-person
 * list. See the module documentation for the full contract.
 */
export function computeDeathsByCentury(records: unknown): DeathsByCenturyResult {
  if (!Array.isArray(records)) {
    throw new Error(`${ERROR_PREFIX}: records must be an array`)
  }

  const counts = new Map<number, number>()
  let undated = 0

  for (const record of records) {
    if (record === null || typeof record !== 'object') {
      throw new Error(`${ERROR_PREFIX}: entry must be an object`)
    }

    const entry = record as Record<string, unknown>
    const personId = entry.personId

    if (typeof personId !== 'string') {
      throw new Error(`${ERROR_PREFIX}: personId must be a string`)
    }

    if (personId === '') {
      throw new Error(`${ERROR_PREFIX}: personId must not be an empty string`)
    }

    const deathDate = entry.deathDate

    if (deathDate === null) {
      undated += 1
      continue
    }

    if (typeof deathDate !== 'string') {
      throw new Error(`${ERROR_PREFIX}: deathDate must be a string or null`)
    }

    const centuryStart = centuryStartOf(deathDate)
    counts.set(centuryStart, (counts.get(centuryStart) ?? 0) + 1)
  }

  const centuries = [...counts.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([centuryStart, count]) => ({ century: String(centuryStart), count }))

  const total = centuries.reduce((sum, row) => sum + row.count, 0)

  return { centuries, total, undated }
}
