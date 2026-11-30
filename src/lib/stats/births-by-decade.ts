/**
 * Births by decade (v352 phase i): pure module for birth aggregation per
 * decade, tree statistics pillar of VISION-stemmagraph. Anchor:
 * wt_statistic.php getBirthsByDecade (line 497) and
 * getCumulativeBirthsByDecade (line 509). Pattern reference, not a code copy.
 * No imports at all, no I/O, no Date.now, no random: a pure transformation of
 * an entry array into numbers.
 *
 * Contract:
 *   computeBirthsByDecade(entries) groups birth counts per decade (decade =
 *   floor(year / 10) * 10), decade integer multiple of 10 in ASC order. Empty
 *   leading and trailing decades of the dated range are TRIMMED; empty
 *   decades in the MIDDLE (inner) are KEPT with value 0 so historical gaps
 *   stay visible, following the anchor semantics. An empty input yields an
 *   empty series without throwing.
 *
 *   computeCumulativeBirthsByDecade(entries) computes the running sum on the
 *   same trimmed series so the cumulative value rises monotonically.
 *
 * Strict parsing pattern v338-v351 (prefix births-by-decade): input not an
 * array, entry not an object, birthDate not a string, format not YYYY-MM-DD,
 * or a calendar-invalid date (including 1900-02-29; 2000-02-29 is valid
 * because 2000 is a leap year) THROW a prefixed Error instead of being
 * silently filtered. Calendar validation uses Date.UTC and reads back the UTC
 * components so it is deterministic in any timezone.
 *
 * Deterministic: input order does not affect the output because accumulation
 * happens per decade key before the series is built.
 */

export interface BirthsByDecadeResult {
  series: Array<{ decade: number; count: number }>
}

export interface CumulativeBirthsByDecadeResult {
  series: Array<{ decade: number; cumulative: number }>
}

const ERROR_PREFIX = 'births-by-decade:'
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * Validate the input and accumulate birth counts per decade. Throws a
 * prefixed births-by-decade: Error for any input contract violation.
 */
function countBirthsPerDecade(entries: unknown): Map<number, number> {
  if (!Array.isArray(entries)) {
    throw new Error(`${ERROR_PREFIX} input must be an array`)
  }

  const counts = new Map<number, number>()

  for (const entry of entries) {
    if (entry === null || typeof entry !== 'object') {
      throw new Error(`${ERROR_PREFIX} entry must be an object`)
    }

    const record = entry as Record<string, unknown>
    const birthDate = record.birthDate

    if (typeof birthDate !== 'string') {
      throw new Error(`${ERROR_PREFIX} birthDate must be a string`)
    }

    const match = DATE_PATTERN.exec(birthDate)

    if (match === null) {
      throw new Error(`${ERROR_PREFIX} date format must be YYYY-MM-DD`)
    }

    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    const utc = new Date(Date.UTC(year, month - 1, day))

    if (
      utc.getUTCFullYear() !== year ||
      utc.getUTCMonth() !== month - 1 ||
      utc.getUTCDate() !== day
    ) {
      throw new Error(`${ERROR_PREFIX} calendar date is invalid: ${birthDate}`)
    }

    const decade = Math.floor(year / 10) * 10
    counts.set(decade, (counts.get(decade) ?? 0) + 1)
  }

  return counts
}

/**
 * Build the full decade series in ASC order from the smallest to the largest
 * dated decade, inner empty decades with value 0, then trim decades with
 * count 0 at the leading and trailing ends. Idempotent: trimming an already
 * trimmed series yields the same series.
 */
function buildTrimmedSeries(
  counts: Map<number, number>,
): Array<{ decade: number; count: number }> {
  const observed = Array.from(counts.keys()).sort((a, b) => a - b)

  if (observed.length === 0) {
    return []
  }

  const first = observed[0]
  const last = observed[observed.length - 1]
  const series: Array<{ decade: number; count: number }> = []

  for (let decade = first; decade <= last; decade += 10) {
    series.push({ decade, count: counts.get(decade) ?? 0 })
  }

  while (series.length > 0 && series[0].count === 0) {
    series.shift()
  }

  while (series.length > 0 && series[series.length - 1].count === 0) {
    series.pop()
  }

  return series
}

/**
 * Compute birth counts per decade. Leading and trailing decades with count 0
 * are trimmed, inner decades with count 0 are kept.
 */
export function computeBirthsByDecade(entries: unknown): BirthsByDecadeResult {
  const counts = countBirthsPerDecade(entries)
  return { series: buildTrimmedSeries(counts) }
}

/**
 * Compute the running sum of births per decade on the same trimmed series,
 * cumulative rising monotonically.
 */
export function computeCumulativeBirthsByDecade(
  entries: unknown,
): CumulativeBirthsByDecadeResult {
  const counts = countBirthsPerDecade(entries)
  const trimmed = buildTrimmedSeries(counts)
  let running = 0
  const series = trimmed.map(({ decade, count }) => {
    running += count
    return { decade, cumulative: running }
  })
  return { series }
}
