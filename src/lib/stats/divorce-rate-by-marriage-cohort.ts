/**
 * Divorce rate by marriage cohort (v370 phase i): pure module for the divorce
 * rate per marriage decade cohort, family statistics pillar of
 * VISION-stemmagraph. Anchor: wt_statistic.php
 * getDivorceRateByMarriageCohort() lines 950 to 952, delegating to
 * DivorceRepository::divorceRateByMarriageCohort(), returns array<int, float>
 * (Family tab). The cohort methodology follows the ONS cohort evidence (MARR
 * cohort denominator, rate per cohort). Pattern reference, not a code copy.
 * No server/ imports, no prisma, no fetch: a pure transformation of an array
 * into numbers.
 *
 * Contract: computeDivorceRateByMarriageCohort(records) accepts a list with
 * ONE entry per family { familyId: string; marriageDate: string | null;
 * divorceDate: string | null }. A null marriageDate means a family without a
 * verified marriage date: VALID, counted in undated, NOT placed in the cohort
 * denominator, not an error. A null divorceDate on a family with a dated
 * marriage means the family lasted: it enters the denominator (married), not
 * the numerator (divorced). Cohort = marriage decade floor(year/10)*10, label
 * string '1950', '1960', etc. A divorceDate WITHOUT a marriageDate in the
 * same entry THROWS (a divorce without a marriage is not valid for the
 * cohort). A divorceDate BEFORE marriageDate THROWS (chronological
 * consistency of one entry).
 * Output:
 *   cohorts: array { cohort, married, divorced, rate } in ASC numeric order,
 *   only cohorts with married >= 1;
 *   rate = divorced / married rounded to 2 decimals (survivalFraction pattern
 *   v328);
 *   totalMarried: sum of married across all cohorts;
 *   totalDivorced: sum of divorced across all cohorts;
 *   undated: count of null marriageDate.
 *
 * Strict indexed parsing pattern v339/v344/v346/v347 (prefix
 * divorce-rate-by-marriage-cohort): records not an array, entry not an
 * object, familyId not a string, familyId an empty string, marriageDate of
 * the wrong type, divorceDate of the wrong type, format not YYYY-MM-DD, month
 * outside 1 to 12 (including 00 and 13), an invalid calendar date, or 29 Feb
 * in a non-leap year all THROW an indexed Error instead of being silently
 * filtered. Duplicate familyId across entries is NOT deduped: every entry
 * still counts, consistent with v344 v346 v347.
 *
 * Deterministic: married and divorced accumulate per cohort in a Map then
 * sort in ASC numeric order, so input order does not affect the output
 * content. No randomness, no system clock, no I/O on the data path.
 */

export interface MarriageCohortRecord {
  familyId: string
  marriageDate: string | null
  divorceDate: string | null
}

export interface DivorceRateByMarriageCohortResult {
  cohorts: {
    cohort: string
    married: number
    divorced: number
    rate: number
  }[]
  totalMarried: number
  totalDivorced: number
  undated: number
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ERROR_PREFIX = 'divorce-rate-by-marriage-cohort'

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (month === 2 && isLeapYear(year)) return 29
  return lengths[month - 1]
}

function parseStrictIsoDate(raw: unknown, entryIndex: number, field: 'marriageDate' | 'divorceDate'): string {
  const where = `entry at index ${entryIndex}`
  if (raw !== null && typeof raw !== 'string') {
    throw new Error(
      `${ERROR_PREFIX}: ${where} ${field} must be a string or null`,
    )
  }
  if (raw === null) return ''
  if (!DATE_PATTERN.test(raw)) {
    throw new Error(
      `${ERROR_PREFIX}: ${where} ${field} format is not YYYY-MM-DD`,
    )
  }
  const year = Number(raw.slice(0, 4))
  const month = Number(raw.slice(5, 7))
  const day = Number(raw.slice(8, 10))
  if (month < 1 || month > 12) {
    throw new Error(
      `${ERROR_PREFIX}: ${where} ${field} month out of range 1..12`,
    )
  }
  if (day < 1 || day > daysInMonth(year, month)) {
    throw new Error(
      `${ERROR_PREFIX}: ${where} ${field} is not a valid calendar date`,
    )
  }
  return raw
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function computeDivorceRateByMarriageCohort(
  records: unknown,
): DivorceRateByMarriageCohortResult {
  if (!Array.isArray(records)) {
    throw new Error(`${ERROR_PREFIX}: input records must be an array`)
  }

  const marriedBy = new Map<number, number>()
  const divorcedBy = new Map<number, number>()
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
    const marriage = parseStrictIsoDate(record.marriageDate, index, 'marriageDate')
    const divorce = parseStrictIsoDate(record.divorceDate, index, 'divorceDate')
    if (marriage === '') {
      if (divorce !== '') {
        throw new Error(
          `${ERROR_PREFIX}: entry at index ${index} divorceDate without marriageDate is not valid for the cohort`,
        )
      }
      undated += 1
      return
    }
    if (divorce !== '' && divorce < marriage) {
      throw new Error(
        `${ERROR_PREFIX}: entry at index ${index} divorceDate before marriageDate is not valid`,
      )
    }
    const cohortStart = Math.floor(Number(marriage.slice(0, 4)) / 10) * 10
    marriedBy.set(cohortStart, (marriedBy.get(cohortStart) ?? 0) + 1)
    if (divorce !== '') {
      divorcedBy.set(cohortStart, (divorcedBy.get(cohortStart) ?? 0) + 1)
    }
  })

  const cohorts = [...marriedBy.keys()]
    .sort((a, b) => a - b)
    .map((cohortStart) => {
      const married = marriedBy.get(cohortStart) as number
      const divorced = divorcedBy.get(cohortStart) ?? 0
      return {
        cohort: String(cohortStart),
        married,
        divorced,
        rate: round2(divorced / married),
      }
    })

  const totalMarried = cohorts.reduce((sum, item) => sum + item.married, 0)
  const totalDivorced = cohorts.reduce((sum, item) => sum + item.divorced, 0)

  return { cohorts, totalMarried, totalDivorced, undated }
}
