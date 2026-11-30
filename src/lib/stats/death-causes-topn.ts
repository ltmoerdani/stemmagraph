/**
 * Death causes top-N (v332 phase i): pure module for the frequency of death
 * causes (2 CAUS under 1 DEAT) across the tree. Anchor: wt_statistic.php
 * lines 1195-1217 getTopDeathCauses delegating to
 * DeathCauseRepository::top($limit) plus countDistinct, case-folded.
 *
 * DEFINITION: input is an array of items { cause: string }, one entry per
 * death with CAUS. Case-folded normalization following the PHP anchor
 * pattern: trim, lowercase, collapse consecutive whitespace into one space.
 * An empty string or whitespace only is dropped silently and counted in
 * excludedEmpty.
 *
 * Deterministic output: items ordered count desc, tie-break alphabetical asc,
 * locale-independent, truncated by the limit. distinctCount = number of
 * unique normalized causes out of totalValid.
 *
 * Strict parser (pattern parental-age-first-child v329): input not an array,
 * element not an object, or cause missing or not a string THROWS an indexed
 * Error prefixed with death-causes-topn. limit must be an integer >= 1,
 * otherwise it THROWS, with no default.
 *
 * Purely deterministic: no I/O, no Date.now, no random.
 */

/** One result row: normalized death cause plus its count. */
export interface DeathCauseRow {
  cause: string
  count: number
}

/** Full top-N death cause result. */
export interface DeathCausesTopnResult {
  items: DeathCauseRow[]
  distinctCount: number
  totalValid: number
  excludedEmpty: number
}

/**
 * Normalize case-folded per the PHP anchor pattern: trim, lowercase,
 * collapse consecutive whitespace into a single space.
 */
function normalizeCause(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Validate the limit: an integer >= 1, otherwise throw an Error. */
function assertLimit(limit: number): void {
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) {
    throw new Error('death-causes-topn: limit must be an integer >= 1')
  }
}

/** Validate one indexed cause item; a malformed shape THROWS. */
function assertItem(raw: unknown, index: number): string {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(`death-causes-topn item[${index}]: missing or not an object`)
  }
  const item = raw as Record<string, unknown>
  if (typeof item.cause !== 'string') {
    throw new Error(`death-causes-topn item[${index}].cause: missing or not a string`)
  }
  return item.cause
}

/**
 * Strict parser: accepts an array of objects. A malformed payload THROWS an
 * indexed Error prefixed with death-causes-topn, never a silent filter.
 */
export function parseDeathCauses(payload: unknown): string[] {
  if (!Array.isArray(payload)) {
    throw new Error('death-causes-topn: payload is not an array')
  }
  return payload.map((item, index) => assertItem(item, index))
}

/**
 * Top-N death causes: case-folded frequency aggregation, order count desc
 * tie-break alphabetical asc, truncated by the limit.
 */
export function deathCausesTopn(input: unknown, limit: number): DeathCausesTopnResult {
  assertLimit(limit)
  const causes = parseDeathCauses(input)

  const counts = new Map<string, number>()
  let totalValid = 0
  let excludedEmpty = 0
  for (const raw of causes) {
    const cause = normalizeCause(raw)
    if (cause === '') {
      excludedEmpty += 1
      continue
    }
    counts.set(cause, (counts.get(cause) ?? 0) + 1)
    totalValid += 1
  }

  const items: DeathCauseRow[] = Array.from(counts.entries())
    .map(([cause, count]) => ({ cause, count }))
    .sort((a, b) => {
      if (a.count !== b.count) return b.count - a.count
      if (a.cause < b.cause) return -1
      if (a.cause > b.cause) return 1
      return 0
    })
    .slice(0, limit)

  return {
    items,
    distinctCount: counts.size,
    totalValid,
    excludedEmpty,
  }
}
