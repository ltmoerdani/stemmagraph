/**
 * Death heatmap period x month (v321 phase i): pure module for the
 * death-count matrix per 25-year bucket x calendar month 1 to 12, pillar 2 of
 * VISION-stemmagraph. Anchor: wt_statistic.php line 555
 * getDeathHeatmapByPeriodMonth(), delegating to
 * LifeSpanRepository::eventHeatmapByPeriodMonth('DEAT'). Symmetric with
 * birth-heatmap.ts (v320, merged 54dd711). No server/ imports, no prisma, no
 * fetch: a pure transformation of partial date arrays.
 *
 * DEFINITION: period index = floor(yearStart / 25) * 25 (25-year buckets are
 * flat, e.g. 1950 falls in period 1950-1974, the year 1949 falls in period
 * 1925-1949). Period label = "<start>-<start+24>".
 *
 * Two layers of checking are kept strictly separate (pattern
 * v308/v318/v319/v320):
 *   - The strict parser parseDeathHeatmapEntries THROWS an Error with the
 *   field name and element index for a malformed payload (not an array,
 *   element not an object, field type not number/null). Silent filtering at
 *   the parser level is FORBIDDEN.
 *   - Values outside the domain are legitimately invalid data: null
 *   yearStart, null monthStart, monthStart outside [1,12], yearStart <= 0
 *   (BCE guard). Such entries are skipped from the matrix and counted in
 *   invalidDeaths, not thrown.
 *
 * Output semantics: an empty input, or all entries invalid, still returns { months:
 * [1..12], periods: [], matrix: [], validDeaths: 0, invalidDeaths: N }
 * without throwing.
 *
 * Deterministic: periods are sorted ascending by start so input order does
 * not change the output shape.
 */

/** Length of one period bucket in years. */
export const DEATH_HEATMAP_PERIOD_SPAN = 25

/** Fixed calendar month tuple 1 to 12, stable output shape. */
export const DEATH_HEATMAP_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const

/** Partial date in the style of the PartialDate column (the relevant subset). */
export interface DeathDateEntry {
  yearStart: number | null
  monthStart: number | null
}

/** One 25-year period that holds data. */
export interface DeathHeatmapPeriod {
  start: number
  label: string
}

/** Heatmap payload: matrix rows align with periods, columns are always 12. */
export interface DeathHeatmapPayload {
  months: number[]
  periods: DeathHeatmapPeriod[]
  matrix: number[][]
  validDeaths: number
  invalidDeaths: number
}

/** Validate one entry; throw an Error with the index and field name. */
function assertDeathDateEntry(raw: unknown, index: number): DeathDateEntry {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`death heatmap entry[${index}]: not an object`)
  }
  const rec = raw as Record<string, unknown>
  const out: DeathDateEntry = { yearStart: 0, monthStart: 0 }
  for (const field of ['yearStart', 'monthStart'] as const) {
    const value = rec[field]
    if (value === undefined) {
      throw new Error(`death heatmap entry[${index}].${field}: missing`)
    }
    if (value !== null && typeof value !== 'number') {
      throw new Error(`death heatmap entry[${index}].${field}: must be a number or null`)
    }
    out[field] = value
  }
  return out
}

/**
 * Strict parser for the death entry payload. THROWS an Error on a malformed
 * shape with the index and field name; NO silent filter. Invalid data is
 * sorted out in the compute layer, not in the parser.
 */
export function parseDeathHeatmapEntries(raw: unknown): DeathDateEntry[] {
  if (!Array.isArray(raw)) {
    throw new Error('death heatmap entries: payload is not an array')
  }
  return raw.map((item, index) => assertDeathDateEntry(item, index))
}

/**
 * Compute the death heatmap matrix per 25-year period x month. Entries
 * outside the domain are counted in invalidDeaths and do not trigger a throw.
 * Only periods holding at least 1 valid death appear in the output, ascending
 * by start; matrix rows align with periods.
 */
export function computeDeathHeatmap(entries: DeathDateEntry[]): DeathHeatmapPayload {
  const counts = new Map<number, number[]>()
  let validDeaths = 0
  let invalidDeaths = 0

  for (const entry of entries) {
    const { yearStart, monthStart } = entry
    const domainValid =
      yearStart !== null &&
      yearStart > 0 &&
      monthStart !== null &&
      monthStart >= 1 &&
      monthStart <= 12
    if (!domainValid) {
      invalidDeaths += 1
      continue
    }
    validDeaths += 1
    const periodStart = Math.floor(yearStart / DEATH_HEATMAP_PERIOD_SPAN) * DEATH_HEATMAP_PERIOD_SPAN
    let row = counts.get(periodStart)
    if (row === undefined) {
      row = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
      counts.set(periodStart, row)
    }
    row[monthStart - 1] += 1
  }

  const starts = Array.from(counts.keys()).sort((a, b) => a - b)
  const periods: DeathHeatmapPeriod[] = starts.map((start) => ({
    start,
    label: `${start}-${start + DEATH_HEATMAP_PERIOD_SPAN - 1}`,
  }))
  const matrix = starts.map((start) => counts.get(start) as number[])

  return {
    months: [...DEATH_HEATMAP_MONTHS],
    periods,
    matrix,
    validDeaths,
    invalidDeaths,
  }
}
