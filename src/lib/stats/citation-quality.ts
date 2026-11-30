/**
 * Citation quality (v377 phase i): pure module for the QUAY GEDCOM 7 citation
 * quality distribution, family statistics pillar of VISION-stemmagraph.
 * Market anchor: webtrees Statistics.php and the
 * magicsunday/webtrees-statistics module only have binary coverage
 * with/without sources, there is NO QUAY confidence-level distribution.
 * GEDCOM 7 (gedcom.io): QUAY {0:1} under SOUR, enum 0 unreliable, 1
 * questionable, 2 secondary, 3 direct primary. Structural pattern reference:
 * citation-coverage (returns null on empty input) and media-by-type (verbatim
 * values without normalization), not a code copy. No server/ imports, no
 * prisma, no fetch, no I/O: a pure transformation of an array into numbers.
 *
 * Contract: computeCitationQuality(citations) accepts a list with ONE entry
 * per event-level citation, shaped like ParsedCitation in
 * src/lib/gedcom/citation.ts:
 *   { sourcePointer: string, quay?: string, note?: string }.
 * An empty input (0-entry array) yields null: empty versus filled is
 * distinguished, the citation-coverage pattern.
 *
 * quay value semantics:
 *   - quay undefined: citation WITHOUT a recorded QUAY sub-structure, counted
 *   in missingQuay (not an error, not invalid).
 *   - quay '0' through '3': valid GEDCOM 7 enum, counted in quayValues. QUAY
 *   '0' (unreliable) is a RECORDED QUAY: it counts in quayValues, NOT
 *   missing. This is the empty-versus-0 distinction.
 *   - any other quay (including the empty string): recorded but not
 *   enum-conformant, counted in invalidQuay with the VERBATIM value, no trim
 *   and no case folding (two values differing in letter case stay two
 *   separate buckets, the media-by-type raw token pattern), distinct values
 *   sorted localeCompare asc.
 *
 * note: only a non-empty string counts as withNote; an empty-string note
 * counts as withoutNote (payloadOf semantics from citation.ts).
 *
 * Output (non-empty input), one object:
 *   total: input length;
 *   quayValues: array { value, count } in ASC value order, only count >= 1;
 *   missingQuay: number of entries with quay undefined;
 *   invalidQuay: array { value, count } of distinct values sorted
 *   localeCompare asc, only count >= 1;
 *   notes: { withNote, withoutNote }.
 * Invariant: total = sum quayValues counts + missingQuay + sum invalidQuay
 * counts.
 *
 * i18n: the module produces STABLE keys (value '0' through '3', categories
 * missing, invalid) and no language strings; label translation is done by the
 * view (media-by-type raw token pattern).
 *
 * Strict indexed parsing (prefix citation-quality, pattern of the other stats
 * modules): citations not an array, entry not an object, sourcePointer not a
 * string or an empty string, quay present but not a string and not undefined,
 * note present but not a string and not undefined all THROW an indexed Error
 * instead of being silently filtered. An empty-string quay does NOT throw: it
 * goes to invalidQuay.
 *
 * Deterministic: counts accumulate in a Map then sort, so input order does
 * not affect the output content. No randomness, no system clock, no I/O on
 * the data path.
 */

export interface CitationQualityEntry {
  sourcePointer: string
  quay?: string
  note?: string
}

export interface CitationQualityCount {
  value: string
  count: number
}

export interface CitationQualityResult {
  total: number
  quayValues: CitationQualityCount[]
  missingQuay: number
  invalidQuay: CitationQualityCount[]
  notes: { withNote: number, withoutNote: number }
}

const VALID_QUAY = new Set(['0', '1', '2', '3'])

export function computeCitationQuality(
  citations: CitationQualityEntry[]
): CitationQualityResult | null {
  if (!Array.isArray(citations)) {
    throw new Error('citation-quality[0]: citations must be an array')
  }

  if (citations.length === 0) {
    return null
  }

  const quayCounts = new Map<string, number>()
  const invalidCounts = new Map<string, number>()
  let missingQuay = 0
  let withNote = 0

  citations.forEach((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new Error(`citation-quality[${index}]: entry must be an object`) 
    }
    if (typeof entry.sourcePointer !== 'string' || entry.sourcePointer === '') {
      throw new Error(`citation-quality[${index}]: sourcePointer must be a non-empty string`)
    }
    if (entry.quay !== undefined && typeof entry.quay !== 'string') {
      throw new Error(`citation-quality[${index}]: quay must be a string or undefined`)
    }
    if (entry.note !== undefined && typeof entry.note !== 'string') {
      throw new Error(`citation-quality[${index}]: note must be a string or undefined`)
    }

    if (entry.quay === undefined) {
      missingQuay += 1
    } else if (VALID_QUAY.has(entry.quay)) {
      quayCounts.set(entry.quay, (quayCounts.get(entry.quay) ?? 0) + 1)
    } else {
      invalidCounts.set(entry.quay, (invalidCounts.get(entry.quay) ?? 0) + 1)
    }

    if (entry.note !== undefined && entry.note !== '') {
      withNote += 1
    }
  })

  const quayValues = [...quayCounts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => a.value.localeCompare(b.value))
  const invalidQuay = [...invalidCounts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => a.value.localeCompare(b.value))

  return {
    total: citations.length,
    quayValues,
    missingQuay,
    invalidQuay,
    notes: { withNote, withoutNote: citations.length - withNote },
  }
}
