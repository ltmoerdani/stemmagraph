/**
 * Religions top-N (v343 phase i): pure module for religion frequency (1 RELI
 * fact per individual) across the tree. Anchor: wt_statistic.php line 1186
 * getTopReligions(int $limit) delegating to religionRepository->top($limit),
 * case-folded so spelling variants merge into one bucket.
 *
 * DEFINITION: input is an array of items { religion: string }, one entry per
 * individual with RELI. Case-folded normalization per contract pattern v343:
 * trim then toLowerCase. A string that is empty after trim goes into a
 * separate 'unknown' series: it does not enter the ranking items, and it does
 * not enter totalDated or distinctCount.
 *
 * Deterministic output: items ordered count desc, tie-break alphabetical asc
 * locale-independent, truncated by the limit, lowercase label. limit defaults
 * to 8 mirroring the anchor topN 8.
 *
 * Strict parser (pattern top-occupations v333): entries not an array, entry
 * not an object, or religion not a string THROWS an indexed Error prefixed
 * with top-religions. limit must be an integer >= 1, otherwise it THROWS with
 * the same prefix.
 *
 * Purely deterministic: no I/O, no Date.now, no random.
 */

/** Full top-N religion result. */
export interface TopReligionsResult {
  items: Array<{ label: string; count: number }>
  totalDated: number
  distinctCount: number
  limit: number
}

/** Validate the limit: an integer >= 1, otherwise throw an Error. */
function assertLimit(limit: number): void {
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) {
    throw new Error('top-religions: limit must be an integer >= 1')
  }
}

/** Validate one indexed religion entry; a malformed shape THROWS. */
function assertEntry(raw: unknown, index: number): string {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(`top-religions: entries[${index}] is not an object`)
  }
  const entry = raw as Record<string, unknown>
  if (typeof entry.religion !== 'string') {
    throw new Error(`top-religions: entries[${index}].religion missing or not a string`)
  }
  return entry.religion
}

/**
 * Strict parser: accepts an array of objects { religion: string }. A
 * malformed payload THROWS an indexed Error prefixed with top-religions,
 * never a silent filter.
 */
export function parseReligions(entries: unknown): string[] {
  if (!Array.isArray(entries)) {
    throw new Error('top-religions: entries are not an array')
  }
  return entries.map((entry, index) => assertEntry(entry, index))
}

/** v343 contract case-folded normalization: trim then lowercase. */
function normalizeReligion(raw: string): string {
  return raw.trim().toLowerCase()
}

/**
 * Top-N religions: case-folded frequency aggregation, order count desc
 * tie-break alphabetical asc, truncated by the limit. An entry that is empty
 * after trim is excluded from the ranking and from every summary number.
 */
export function computeTopReligions(
  entries: unknown,
  options?: { limit?: number },
): TopReligionsResult {
  const limit = options?.limit ?? 8
  assertLimit(limit)
  const religions = parseReligions(entries)

  const counts = new Map<string, number>()
  let totalDated = 0
  for (const raw of religions) {
    const religion = normalizeReligion(raw)
    if (religion === '') continue
    counts.set(religion, (counts.get(religion) ?? 0) + 1)
    totalDated += 1
  }

  const items = Array.from(counts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => {
      if (a.count !== b.count) return b.count - a.count
      if (a.label < b.label) return -1
      if (a.label > b.label) return 1
      return 0
    })
    .slice(0, limit)

  return { items, totalDated, distinctCount: counts.size, limit }
}
