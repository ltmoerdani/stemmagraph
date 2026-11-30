/**
 * Family size stacked by decade (v369 phase i): pure module for the family
 * size pivot per decade, tree statistics pillar of VISION-stemmagraph.
 * Anchor: wt_statistic.php getFamilySizeStackedByDecade (line 987),
 * StackedBarPayload with one bar per decade and stack segments 1/2/3/4+
 * children. Pattern reference, not a code copy. No imports at all, no I/O, no
 * Date, no random: a pure transformation of an entry array into numbers.
 *
 * Contract:
 *   computeFamilySizeStackedByDecade(entries) accepts an array of entries { referenceYear:
 *   number, childIds: string[] }. referenceYear is the family reference year
 *   (e.g. the parents' marriage year) from the upper data layer; childIds is
 *   the list of child ids (GEDCOM 7 term CHIL, pattern v287). Decade =
 *   floor(referenceYear / 10) * 10.
 *
 *   Segments per bar follow the anchor: one = 1 child, two = 2, three = 3,
 *   fourPlus = >= 4 children. A family with 0 children does not enter a stack
 *   segment; it is counted separately as childless per bar (a consistent
 *   adaptation of bucket zero v287). total = one + two + three + fourPlus +
 *   childless.
 *
 *   Bars are sorted by decade ASC. Empty leading and trailing decades of the
 *   dated range are TRIMMED; empty decades in the MIDDLE (inner) are KEPT
 *   with every segment 0 so historical gaps stay visible, the
 *   births-by-decade pattern v352. A decade holding only childless families
 *   is still recorded so it is not treated as empty. An empty input yields
 *   empty bars without throwing.
 *
 * Strict parsing pattern v367 (prefix family-size-stacked-by-decade): input
 * not an array, entry not an object, referenceYear not a finite integer,
 * childIds not an array of strings all THROW a prefixed Error instead of
 * being silently filtered.
 *
 * Deterministic: input order does not affect the output because accumulation
 * happens per decade key before the series is built.
 */

export interface FamilySizeStackedBar {
  decade: number
  one: number
  two: number
  three: number
  fourPlus: number
  childless: number
  total: number
}

export interface FamilySizeStackedByDecadeResult {
  bars: Array<FamilySizeStackedBar>
}

interface DecadeBucket {
  one: number
  two: number
  three: number
  fourPlus: number
  childless: number
}

const ERROR_PREFIX = 'family-size-stacked-by-decade:'

function emptyBucket(): DecadeBucket {
  return { one: 0, two: 0, three: 0, fourPlus: 0, childless: 0 }
}

/**
 * Validate the input and accumulate families per size segment within their
 * own decade. Throws a prefixed family-size-stacked-by-decade Error for any
 * input contract violation.
 */
function aggregatePerDecade(entries: unknown): Map<number, DecadeBucket> {
  if (!Array.isArray(entries)) {
    throw new Error(`${ERROR_PREFIX} input must be an array`)
  }

  const buckets = new Map<number, DecadeBucket>()

  for (const entry of entries) {
    if (entry === null || typeof entry !== 'object') {
      throw new Error(`${ERROR_PREFIX} entry must be an object`)
    }

    const record = entry as Record<string, unknown>
    const referenceYear = record.referenceYear
    const childIds = record.childIds

    if (typeof referenceYear !== 'number' || !Number.isInteger(referenceYear)) {
      throw new Error(
        `${ERROR_PREFIX} referenceYear must be a finite integer: ${String(referenceYear)}`,
      )
    }

    if (!Array.isArray(childIds)) {
      throw new Error(`${ERROR_PREFIX} childIds must be an array`)
    }

    for (const childId of childIds) {
      if (typeof childId !== 'string') {
        throw new Error(`${ERROR_PREFIX} childIds must contain only strings`)
      }
    }

    const decade = Math.floor(referenceYear / 10) * 10
    const bucket = buckets.get(decade) ?? emptyBucket()

    switch (childIds.length) {
      case 0:
        bucket.childless += 1
        break
      case 1:
        bucket.one += 1
        break
      case 2:
        bucket.two += 1
        break
      case 3:
        bucket.three += 1
        break
      default:
        bucket.fourPlus += 1
        break
    }

    buckets.set(decade, bucket)
  }

  return buckets
}

/**
 * Build the full decade bars in ASC order from the smallest to the largest
 * dated decade, inner empty decades with 0 in every segment, then trim
 * decades without data at the leading and trailing ends. Idempotent: trimming
 * already trimmed bars yields the same bars.
 */
function buildTrimmedBars(buckets: Map<number, DecadeBucket>): Array<FamilySizeStackedBar> {
  const observed = Array.from(buckets.keys()).sort((a, b) => a - b)

  if (observed.length === 0) {
    return []
  }

  const first = observed[0]
  const last = observed[observed.length - 1]
  const bars: Array<FamilySizeStackedBar> = []

  for (let decade = first; decade <= last; decade += 10) {
    const bucket = buckets.get(decade) ?? emptyBucket()
    bars.push({
      decade,
      one: bucket.one,
      two: bucket.two,
      three: bucket.three,
      fourPlus: bucket.fourPlus,
      childless: bucket.childless,
      total: bucket.one + bucket.two + bucket.three + bucket.fourPlus + bucket.childless,
    })
  }

  while (bars.length > 0 && bars[0].total === 0) {
    bars.shift()
  }

  while (bars.length > 0 && bars[bars.length - 1].total === 0) {
    bars.pop()
  }

  return bars
}

/**
 * Family size pivot per decade: stack 1/2/3/4+ children plus childless
 * separately. Leading and trailing decades without data are trimmed, inner
 * decades without data are kept empty.
 */
export function computeFamilySizeStackedByDecade(
  entries: unknown,
): FamilySizeStackedByDecadeResult {
  const buckets = aggregatePerDecade(entries)
  return { bars: buildTrimmedBars(buckets) }
}
