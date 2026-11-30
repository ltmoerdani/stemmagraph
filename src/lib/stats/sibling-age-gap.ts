/**
 * Sibling age gap (v344 phase i): pure module for the distribution of year
 * gaps between consecutive siblings, tree statistics pillar of
 * VISION-stemmagraph. Anchor: wt_statistic.php lines 976 to 985
 * getSiblingAgeGapDistribution() delegating to
 * childrenRepository->siblingAgeGapDistribution(), the official anchor doc
 * comment "Distribution of gaps (years) between consecutive siblings".
 * Pattern reference, not a code copy. No server/ imports, no prisma, no
 * fetch: a pure transformation of a family array into numbers.
 *
 * Contract: computeSiblingAgeGap(families, options?) accepts a list of
 * families { familyId: string; children: { id: string; birthDate: string }[]
 * } and produces:
 *   gapsByYears: a map keyed by the gap year as a string ('0', '1', '2', ...)
 *   from CONSECUTIVE child pairs sorted by birthDate ascending; gap = the
 *   calendar year component difference, not the day difference; gap 0
 *   (same-year twins) goes into the key '0';
 *   totalPairs: number of all counted consecutive pairs;
 *   familiesCounted: number of UNIQUE families contributing at least one pair
 *   (a duplicate familyId still has its gaps counted);
 *   maxGap: the largest counted gap, NULL when there is no pair.
 *
 * options.maxGapCap integer >= 1 default 30: a gap above the cap still enters
 * totalPairs BUT its bucket is merged into the literal key `>=${maxGapCap}`
 * (e.g. '>=30'), mirroring the anchor histogram intent so the output stays
 * bounded.
 *
 * Strict indexed parsing pattern v339 (prefix sibling-age-gap): families not
 * an array, entry not an object, familyId not a string, children not an
 * array, child not an object, id not a string, birthDate not a string, format
 * not YYYY-MM-DD, month outside 1 to 12, a calendar-invalid date (including
 * 29 Feb in a non-leap year), or maxGapCap not an integer >= 1 all THROW an
 * indexed Error instead of being silently filtered. A family with fewer than
 * 2 dated children is skipped without error (no gap to count).
 *
 * Deterministic: no randomness, no system clock on the data path.
 * Accumulation happens in a map so the input order of families does not
 * affect the output values.
 */

export interface SiblingAgeGapSibling {
  id: string
  birthDate: string
}

export interface SiblingAgeGapFamily {
  familyId: string
  children: SiblingAgeGapSibling[]
}

export interface SiblingAgeGapResult {
  gapsByYears: Record<string, number>
  totalPairs: number
  familiesCounted: number
  maxGap: number | null
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ERROR_PREFIX = 'sibling-age-gap'
const DEFAULT_MAX_GAP_CAP = 30

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (month === 2 && isLeapYear(year)) return 29
  return lengths[month - 1]
}

function parseStrictIsoDateYear(
  raw: unknown,
  familyIndex: number,
  childIndex: number,
): number {
  const where = `family at index ${familyIndex} child at index ${childIndex}`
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
  if (month < 1 || month > 12) {
    throw new Error(
      `${ERROR_PREFIX}: ${where} birthDate month out of range 1..12`,
    )
  }
  if (day < 1 || day > daysInMonth(year, month)) {
    throw new Error(
      `${ERROR_PREFIX}: ${where} birthDate is not a valid calendar date`,
    )
  }
  return year
}

export function computeSiblingAgeGap(
  families: unknown,
  options?: { maxGapCap?: number },
): SiblingAgeGapResult {
  if (!Array.isArray(families)) {
    throw new Error(`${ERROR_PREFIX}: input families must be an array`)
  }

  let maxGapCap = DEFAULT_MAX_GAP_CAP
  if (options !== undefined && options.maxGapCap !== undefined) {
    const cap = options.maxGapCap
    if (!Number.isInteger(cap) || cap < 1) {
      throw new Error(`${ERROR_PREFIX}: maxGapCap must be an integer >= 1`)
    }
    maxGapCap = cap
  }

  const gapsByYears: Record<string, number> = {}
  const contributingFamilies = new Set<string>()
  let totalPairs = 0
  let maxGap: number | null = null

  families.forEach((family, familyIndex) => {
    if (typeof family !== 'object' || family === null || Array.isArray(family)) {
      throw new Error(
        `${ERROR_PREFIX}: family at index ${familyIndex} is not an object`,
      )
    }
    const record = family as Record<string, unknown>
    if (typeof record.familyId !== 'string') {
      throw new Error(
        `${ERROR_PREFIX}: family at index ${familyIndex} familyId must be a string`,
      )
    }
    if (!Array.isArray(record.children)) {
      throw new Error(
        `${ERROR_PREFIX}: family at index ${familyIndex} children must be an array`,
      )
    }

    const datedChildren = record.children.map((child, childIndex) => {
      if (typeof child !== 'object' || child === null || Array.isArray(child)) {
        throw new Error(
          `${ERROR_PREFIX}: family at index ${familyIndex} child at index ${childIndex} is not an object`,
        )
      }
      const entry = child as Record<string, unknown>
      if (typeof entry.id !== 'string') {
        throw new Error(
          `${ERROR_PREFIX}: family at index ${familyIndex} child at index ${childIndex} id must be a string`,
        )
      }
      // Explicit guard: parseStrictIsoDateYear also validates, but its
      // narrowing does not carry over to the result object, so the string
      // comparison in the sort below cannot be guaranteed without this check.
      if (typeof entry.birthDate !== 'string') {
        throw new Error(
          `${ERROR_PREFIX}: family at index ${familyIndex} child at index ${childIndex} birthDate must be a string`,
        )
      }
      return {
        id: entry.id,
        birthDate: entry.birthDate,
        year: parseStrictIsoDateYear(entry.birthDate, familyIndex, childIndex),
      }
    })

    if (datedChildren.length < 2) return

    datedChildren.sort((a, b) => {
      if (a.birthDate < b.birthDate) return -1
      if (a.birthDate > b.birthDate) return 1
      return 0
    })

    for (let i = 0; i < datedChildren.length - 1; i += 1) {
      const gap = datedChildren[i + 1].year - datedChildren[i].year
      const key = gap > maxGapCap ? `>=${maxGapCap}` : String(gap)
      gapsByYears[key] = (gapsByYears[key] ?? 0) + 1
      totalPairs += 1
      if (maxGap === null || gap > maxGap) maxGap = gap
    }
    contributingFamilies.add(record.familyId)
  })

  return {
    gapsByYears,
    totalPairs,
    familiesCounted: contributingFamilies.size,
    maxGap,
  }
}
