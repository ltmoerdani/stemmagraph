/**
 * Family status (v354 phase i): pure module for the marital status breakdown
 * of living individuals as four donut chart slices, tree statistics pillar of
 * VISION-stemmagraph. Anchor: wt_statistic.php getFamilyStatusData (line 267)
 * delegating to familyRepository::classifyLivingIndividuals. Pattern
 * reference, not a code copy. No imports at all, no I/O, no Date.now, no
 * random: a pure transformation of an entry array.
 *
 * Contract:
 *   computeFamilyStatus(entries) counts the marital status distribution from
 *   entries that already carry the maritalStatus produced by the upstream
 *   classification (webtrees anchor precedence: current > divorced > widowed
 *   > single). The output ALWAYS has exactly four entries in the fixed order
 *   Married, Single, Widowed, Divorced, without clamping, and total is the
 *   sum of the four values. An empty array yields total 0 with four entries
 *   valued 0.
 *
 * PM design decision: the anchor PHP class property is not replicated because
 * it is bound to presentation; it is replaced by a TypeScript kind with the
 * same semantics (consistent with decision v353).
 *
 * Strict parsing pattern v338-v353 (prefix family-status): input not an
 * array, an entry that is not an object at some index, maritalStatus not a
 * string, or a value that is not one of the four canonical ones (married,
 * single, widowed, divorced) after trim and lowercase all THROW a prefixed
 * Error instead of being silently filtered.
 */

export type FamilyStatusKind = 'married' | 'single' | 'widowed' | 'divorced'

export interface FamilyStatusResult {
  total: number
  classes: Array<{ label: string; value: number; kind: FamilyStatusKind }>
}

const ERROR_PREFIX = 'family-status:'

/**
 * Fixed output order, mirroring the webtrees anchor that emits
 * four buckets with ?? 0.
 */
const CANONICAL_ORDER: Array<{ kind: FamilyStatusKind; label: string }> = [
  { kind: 'married', label: 'Married' },
  { kind: 'single', label: 'Single' },
  { kind: 'widowed', label: 'Widowed' },
  { kind: 'divorced', label: 'Divorced' },
]

function isIndexableObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Canonical value normalization: trim then lowercase. Returns null when the
 * value is not one of the four official kinds.
 */
function toKind(normalized: string): FamilyStatusKind | null {
  switch (normalized) {
    case 'married':
      return 'married'
    case 'single':
      return 'single'
    case 'widowed':
      return 'widowed'
    case 'divorced':
      return 'divorced'
    default:
      return null
  }
}

/**
 * Compute the marital status breakdown of living individuals for the donut
 * chart. Pure and deterministic: no input mutation, no network or time
 * access.
 */
export function computeFamilyStatus(entries: unknown): FamilyStatusResult {
  if (!Array.isArray(entries)) {
    throw new Error(`${ERROR_PREFIX} input must be an array of entries`)
  }

  const counts: Record<FamilyStatusKind, number> = {
    married: 0,
    single: 0,
    widowed: 0,
    divorced: 0,
  }

  for (const raw of entries) {
    if (!isIndexableObject(raw)) {
      throw new Error(`${ERROR_PREFIX} entry must be an object at an index`)
    }
    const status = raw['maritalStatus']
    if (typeof status !== 'string') {
      throw new Error(`${ERROR_PREFIX} field maritalStatus must be a string`)
    }
    const kind = toKind(status.trim().toLowerCase())
    if (kind === null) {
      throw new Error(`${ERROR_PREFIX} maritalStatus value is not canonical: ${status}`)
    }
    counts[kind] += 1
  }

  const classes = CANONICAL_ORDER.map((canonical) => ({
    label: canonical.label,
    value: counts[canonical.kind],
    kind: canonical.kind,
  }))
  const total = classes.reduce((acc, entry) => acc + entry.value, 0)

  return { total, classes }
}
