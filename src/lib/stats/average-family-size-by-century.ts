/**
 * Average family size by century (v371 phase i): pure module for the mean
 * number of children per family per marriage century, family statistics
 * pillar of VISION-stemmagraph. Anchor: wt_statistic.php
 * getAverageFamilySizeByCentury() lines 996 to 998, delegating to
 * ChildrenRepository::averageFamilySizeByCentury(), returns LineChartPayload
 * (Family tab). Century bucketing floor(year/100)*100 matches the label
 * pattern v347/v352; the mean is rounded to 2 decimals per pattern v328/v370.
 * Pattern reference, not a code copy. No server/ imports, no prisma, no
 * fetch: a pure transformation of an array into numbers.
 *
 * Contract: computeAverageFamilySizeByCentury(records) accepts a list with
 * exactly ONE entry per family { familyId: string; marriageDate: string |
 * null; childIds: string[] }. A null marriageDate means a family without a
 * verified marriage date: VALID, counted in undated, NOT placed in a century
 * cohort, not an error. A family without children (empty childIds) STILL
 * enters the denominator of its marriage century so the mean is pulled toward
 * zero, consistent with putting childless families in the size-statistic
 * denominator (v369). Century = marriage century floor(year/100)*100, label
 * string '1800', '1900', etc.
 * Output:
 *   centuries: array { century, families, totalChildren, average } in ASC
 *   numeric order, only centuries with families >= 1;
 *   average = totalChildren / families rounded to 2 decimals (pattern v370);
 *   totalFamilies: count of families across all centuries (excluding
 *   undated);
 *   totalChildren: count of children across all dated families;
 *   undated: count of null marriageDate.
 *
 * Strict indexed parsing pattern v339/v344/v346/v347/v370 (prefix
 * average-family-size-by-century): records not an array, entry not an object,
 * familyId not a string, familyId an empty string, marriageDate of the wrong
 * type, format not YYYY-MM-DD, month outside 1 to 12 (including 00 and 13),
 * an invalid calendar date, 29 Feb in a non-leap year, childIds not an array,
 * or a childIds element that is not a string all THROW an indexed Error
 * instead of being silently filtered. Duplicate familyId across entries is
 * NOT deduped: every entry still counts, consistent with v344 v346 v347.
 *
 * Deterministic: families and children accumulate per century in a Map then
 * sort in ASC numeric order, so input order does not affect the output
 * content. No randomness, no system clock, no I/O on the data path.
 */

export interface FamilyCenturyRecord {
  familyId: string
  marriageDate: string | null
  childIds: string[]
}

export interface AverageFamilySizeByCenturyResult {
  centuries: {
    century: string
    families: number
    totalChildren: number
    average: number
  }[]
  totalFamilies: number
  totalChildren: number
  undated: number
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ERROR_PREFIX = 'average-family-size-by-century'

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (month === 2 && isLeapYear(year)) return 29
  return lengths[month - 1]
}

function parseStrictIsoDate(raw: unknown, entryIndex: number): string {
  const where = `entry at index ${entryIndex}`
  if (raw !== null && typeof raw !== 'string') {
    throw new Error(
      `${ERROR_PREFIX}: ${where} marriageDate must be a string or null`,
    )
  }
  if (raw === null) return ''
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
  return raw
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function computeAverageFamilySizeByCentury(
  records: unknown,
): AverageFamilySizeByCenturyResult {
  if (!Array.isArray(records)) {
    throw new Error(`${ERROR_PREFIX}: input records must be an array`)
  }

  const familiesBy = new Map<number, number>()
  const childrenBy = new Map<number, number>()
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
    if (!Array.isArray(record.childIds)) {
      throw new Error(
        `${ERROR_PREFIX}: entry at index ${index} childIds must be an array`,
      )
    }
    record.childIds.forEach((childId, childIndex) => {
      if (typeof childId !== 'string') {
        throw new Error(
          `${ERROR_PREFIX}: entry at index ${index} childIds position ${childIndex} must be a string`,
        )
      }
    })
    const marriage = parseStrictIsoDate(record.marriageDate, index)
    if (marriage === '') {
      undated += 1
      return
    }
    const centuryStart = Math.floor(Number(marriage.slice(0, 4)) / 100) * 100
    familiesBy.set(centuryStart, (familiesBy.get(centuryStart) ?? 0) + 1)
    childrenBy.set(
      centuryStart,
      (childrenBy.get(centuryStart) ?? 0) + record.childIds.length,
    )
  })

  const centuries = [...familiesBy.keys()]
    .sort((a, b) => a - b)
    .map((centuryStart) => {
      const families = familiesBy.get(centuryStart) as number
      const totalChildren = childrenBy.get(centuryStart) ?? 0
      return {
        century: String(centuryStart),
        families,
        totalChildren,
        average: round2(totalChildren / families),
      }
    })

  const totalFamilies = centuries.reduce((sum, item) => sum + item.families, 0)
  const totalChildren = centuries.reduce(
    (sum, item) => sum + item.totalChildren,
    0,
  )

  return { centuries, totalFamilies, totalChildren, undated }
}
