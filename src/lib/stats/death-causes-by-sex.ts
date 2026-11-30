/**
 * Death causes by sex (v334 phase i): pure module for the frequency of death
 * causes (2 CAUS under 1 DEAT) split per sex. A natural extension of v332
 * death-causes-topn (1a5502d); external calibration is the WHO Global Health
 * Estimates, where top causes of death differ by sex. The WHO comparison is
 * optional, top-N relies on the tree's own data.
 *
 * DEFINITION: input is an array of items { cause: string, sex: string }, one
 * entry per death with CAUS. Cause normalization is case-folded with the v332
 * anchor pattern: trim, lowercase, collapse consecutive whitespace into one
 * space. Sex: trim then uppercase; a sex other than F and M (including an
 * empty or whitespace sex) goes into the U series.
 *
 * An empty or whitespace-only cause is dropped silently and counted in
 * excludedEmpty; an entry where both are empty is counted in excludedEmpty
 * once (the drop decision is driven by cause, not by both).
 *
 * THREE independent series F, M, U are ALWAYS present in the output even when
 * empty. Each series: items ordered count desc, tie-break alphabetical asc,
 * locale-independent, truncated by the same limit, plus totalValid per
 * series. distinctCount = unique normalized causes ACROSS series. Global
 * totalValid = entries that entered the count.
 *
 * Strict parser (pattern v332): input not an array, element not an object,
 * cause missing or not a string, or sex missing or not a string THROWS an
 * indexed Error prefixed with death-causes-by-sex. limit must be an integer
 * >= 1, otherwise it THROWS, with no default.
 *
 * Purely deterministic: no I/O, no Date.now, no random.
 */

/** One result row: normalized death cause plus its count. */
export interface DeathCauseRow {
  cause: string
  count: number
}

/** One sex series: top-N items plus the number of valid entries in that series. */
export interface DeathCausesBySexSeries {
  items: DeathCauseRow[]
  totalValid: number
}

/** Full top-N death cause result split per sex. */
export interface DeathCausesBySexResult {
  series: {
    F: DeathCausesBySexSeries
    M: DeathCausesBySexSeries
    U: DeathCausesBySexSeries
  }
  distinctCount: number
  totalValid: number
  excludedEmpty: number
}

/** Series keys that are always present in the output. */
const SERIES_KEYS = ['F', 'M', 'U'] as const
type SeriesKey = (typeof SERIES_KEYS)[number]

/**
 * Normalize cause case-folded per the v332 anchor pattern: trim, lowercase,
 * collapse consecutive whitespace into a single space.
 */
function normalizeCause(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Normalize sex: trim then uppercase. */
function normalizeSex(raw: string): string {
  return raw.trim().toUpperCase()
}

/** Map a normalized sex to a series key: F and M as is, anything else U. */
function seriesKeyOf(sex: string): SeriesKey {
  return sex === 'F' || sex === 'M' ? sex : 'U'
}

/** Validate the limit: an integer >= 1, otherwise throw an Error. */
function assertLimit(limit: number): void {
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) {
    throw new Error('death-causes-by-sex: limit must be an integer >= 1')
  }
}

/** Validate one indexed cause plus sex item; a malformed shape THROWS. */
function assertItem(raw: unknown, index: number): { cause: string; sex: string } {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(`death-causes-by-sex item[${index}]: missing or not an object`)
  }
  const item = raw as Record<string, unknown>
  if (typeof item.cause !== 'string') {
    throw new Error(`death-causes-by-sex item[${index}].cause: missing or not a string`)
  }
  if (typeof item.sex !== 'string') {
    throw new Error(`death-causes-by-sex item[${index}].sex: missing or not a string`)
  }
  return { cause: item.cause, sex: item.sex }
}

/**
 * Strict parser: accepts an array of objects pairing cause plus sex. A
 * malformed payload THROWS an indexed Error prefixed with
 * death-causes-by-sex, never a silent filter.
 */
export function parseDeathCausesBySex(payload: unknown): Array<{ cause: string; sex: string }> {
  if (!Array.isArray(payload)) {
    throw new Error('death-causes-by-sex: payload is not an array')
  }
  return payload.map((item, index) => assertItem(item, index))
}

/**
 * Top-N death causes per sex: case-folded frequency aggregation across three
 * independent series F, M, U, order count desc tie-break alphabetical asc,
 * each series truncated by the same limit.
 */
export function deathCausesBySex(input: unknown, limit: number): DeathCausesBySexResult {
  assertLimit(limit)
  const entries = parseDeathCausesBySex(input)

  const counts: Record<SeriesKey, Map<string, number>> = {
    F: new Map(),
    M: new Map(),
    U: new Map(),
  }
  const totals: Record<SeriesKey, number> = { F: 0, M: 0, U: 0 }
  let totalValid = 0
  let excludedEmpty = 0

  for (const entry of entries) {
    const cause = normalizeCause(entry.cause)
    if (cause === '') {
      excludedEmpty += 1
      continue
    }
    const key = seriesKeyOf(normalizeSex(entry.sex))
    counts[key].set(cause, (counts[key].get(cause) ?? 0) + 1)
    totals[key] += 1
    totalValid += 1
  }

  const buildSeries = (key: SeriesKey): DeathCausesBySexSeries => ({
    items: Array.from(counts[key].entries())
      .map(([cause, count]) => ({ cause, count }))
      .sort((a, b) => {
        if (a.count !== b.count) return b.count - a.count
        if (a.cause < b.cause) return -1
        if (a.cause > b.cause) return 1
        return 0
      })
      .slice(0, limit),
    totalValid: totals[key],
  })

  const distinct = new Set<string>()
  for (const key of SERIES_KEYS) {
    for (const cause of counts[key].keys()) {
      distinct.add(cause)
    }
  }

  return {
    series: {
      F: buildSeries('F'),
      M: buildSeries('M'),
      U: buildSeries('U'),
    },
    distinctCount: distinct.size,
    totalValid,
    excludedEmpty,
  }
}
