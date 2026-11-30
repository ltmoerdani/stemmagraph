/**
 * Childless families (v353 phase i): pure module for the breakdown of
 * families without children per labeled category, tree statistics pillar of
 * VISION-stemmagraph. Anchor: wt_statistic.php
 * getChildlessFamiliesDistribution (line 1046) delegating to
 * childrenRepository::childlessFamiliesDistribution. Pattern reference, not a
 * code copy. No imports at all, no I/O, no Date.now, no random: a pure
 * transformation of an entry array.
 *
 * Contract:
 *   computeChildlessFamilies(entries) returns the summed value total and a
 *   classes list holding the original label, value, and kind as the semantic
 *   counterpart of the anchor PHP class property bound to the donut
 *   presentation. Kind is mapped from the label after normalization
 *   (lowercase, trim, collapse whitespace, hyphens to spaces): a label
 *   containing the phrase have children / with children / has children =
 *   'withChildren'; containing childless without that qualifier =
 *   'childless'; otherwise 'other'.
 *
 * Strict parsing pattern v338-v352 (prefix childless-families): input not an
 * array, an entry that is not an object at some index, a label that is not a
 * string or is empty, or a value that is not a non-negative integer number
 * all THROW a prefixed Error instead of being silently filtered. An empty
 * array yields total 0 with empty classes without throwing.
 */

export interface ChildlessEntry {
  label: string
  value: number
}

export type ChildlessKind = 'childless' | 'withChildren' | 'other'

export interface ChildlessFamiliesResult {
  total: number
  classes: Array<{ label: string; value: number; kind: ChildlessKind }>
}

const ERROR_PREFIX = 'childless-families:'

/**
 * Label normalization: lowercase, hyphens to spaces, trim, collapse excess
 * whitespace.
 */
function normalizeLabel(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015-]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

function classify(normalized: string): ChildlessKind {
  if (
    normalized.includes('have children') ||
    normalized.includes('with children') ||
    normalized.includes('has children')
  ) {
    return 'withChildren'
  }
  if (normalized.includes('childless')) {
    return 'childless'
  }
  return 'other'
}

/**
 * Compute the childless-family breakdown from labeled entries. Throws a
 * prefixed childless-families: Error for any input contract violation.
 */
export function computeChildlessFamilies(entries: unknown): ChildlessFamiliesResult {
  if (!Array.isArray(entries)) {
    throw new Error(`${ERROR_PREFIX} input must be an array`)
  }

  let total = 0
  const classes: ChildlessFamiliesResult['classes'] = []

  for (const entry of entries) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`${ERROR_PREFIX} entry must be an object`)
    }

    const record = entry as Record<string, unknown>
    const { label, value } = record

    if (typeof label !== 'string' || label.trim().length === 0) {
      throw new Error(`${ERROR_PREFIX} label must be a non-empty string`)
    }

    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
      throw new Error(`${ERROR_PREFIX} value must be a non-negative integer number`)
    }

    classes.push({ label, value, kind: classify(normalizeLabel(label)) })
    total += value
  }

  return { total, classes }
}
