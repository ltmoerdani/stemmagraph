/**
 * Occupations top-N (v333 phase i): pure module for occupation frequency (1
 * OCCU per individual) across the tree. Anchor: wt_statistic.php lines
 * 1157-1169 getTopOccupations delegating to OccupationRepository::top($limit)
 * plus countDistinct, case-folded.
 *
 * DEFINITION: input is an array of items { occupation: string }, one entry
 * per individual with OCCU. Case-folded normalization following the PHP
 * anchor pattern: trim, lowercase, collapse consecutive whitespace into one
 * space. An empty string or whitespace only is dropped silently and counted
 * in excludedEmpty.
 *
 * Deterministic output: items ordered count desc, tie-break alphabetical asc
 * locale-independent, truncated by the limit. distinctCount = number of
 * unique normalized values out of totalValid. Contract decision v333: the
 * output label uses the lowercase normalized form (a deviation from the PHP
 * anchor first-seen original casing, a phase ii candidate).
 *
 * Strict parser (pattern death-causes-topn v332): input not an array, element
 * not an object, or occupation missing or not a string THROWS an indexed
 * Error prefixed with top-occupations. limit must be an integer >= 1,
 * otherwise it THROWS, with no default.
 *
 * Purely deterministic: no I/O, no Date.now, no random.
 */

/** One result row: normalized occupation plus its count. */
export interface TopOccupationRow {
  occupation: string
  count: number
}

/** Full top-N occupation result. */
export interface TopOccupationsResult {
  items: TopOccupationRow[]
  distinctCount: number
  totalValid: number
  excludedEmpty: number
}

/**
 * Normalize case-folded per the PHP anchor pattern: trim, lowercase,
 * collapse consecutive whitespace into a single space.
 */
function normalizeOccupation(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Validate the limit: an integer >= 1, otherwise throw an Error. */
function assertLimit(limit: number): void {
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) {
    throw new Error('top-occupations: limit must be an integer >= 1')
  }
}

/** Validate one indexed occupation item; a malformed shape THROWS. */
function assertItem(raw: unknown, index: number): string {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(`top-occupations item[${index}]: missing or not an object`)
  }
  const item = raw as Record<string, unknown>
  if (typeof item.occupation !== 'string') {
    throw new Error(`top-occupations item[${index}].occupation: missing or not a string`)
  }
  return item.occupation
}

/**
 * Strict parser: accepts an array of objects. A malformed payload THROWS an
 * indexed Error prefixed with top-occupations, never a silent filter.
 */
export function parseOccupations(payload: unknown): string[] {
  if (!Array.isArray(payload)) {
    throw new Error('top-occupations: payload is not an array')
  }
  return payload.map((item, index) => assertItem(item, index))
}

/**
 * Top-N occupations: case-folded frequency aggregation, order count desc
 * tie-break alphabetical asc, truncated by the limit.
 */
export function topOccupations(input: unknown, limit: number): TopOccupationsResult {
  assertLimit(limit)
  const occupations = parseOccupations(input)

  const counts = new Map<string, number>()
  let totalValid = 0
  let excludedEmpty = 0
  for (const raw of occupations) {
    const occupation = normalizeOccupation(raw)
    if (occupation === '') {
      excludedEmpty += 1
      continue
    }
    counts.set(occupation, (counts.get(occupation) ?? 0) + 1)
    totalValid += 1
  }

  const items: TopOccupationRow[] = Array.from(counts.entries())
    .map(([occupation, count]) => ({ occupation, count }))
    .sort((a, b) => {
      if (a.count !== b.count) return b.count - a.count
      if (a.occupation < b.occupation) return -1
      if (a.occupation > b.occupation) return 1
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
