/**
 * Occupation inheritance (v348 phase i): pure module for the flow of
 * profession from parent to child, family statistics pillar of
 * VISION-stemmagraph. Anchor: Statistic.php getOccupationInheritance() lines
 * 1240 to 1243, delegating to
 * OccupationInheritanceRepository::occupationInheritance(), a
 * SankeyFlowsPayload from parent to child (Overview tab, Sankey parent ->
 * child occupation). Symmetric with the top-occupations v333 module for label
 * normalization. Pattern reference, not a code copy. No server/ imports, no
 * prisma, no fetch, no fs: a pure transformation of an array into numbers.
 *
 * Contract: computeOccupationInheritance(records) accepts a list with ONE
 * entry PER CHILD { childId, childProfession, fatherProfession,
 * motherProfession }. One child produces ONE flow for EACH parent whose
 * profession is valid, so a child with a father and a mother in a profession
 * contributes two flows at once. A child without a valid profession is
 * DROPPED (following the anchor: a flow needs two ends). A child with a
 * profession and no parent with a profession contributes nothing.
 *
 * Label normalization pattern v333: trim, lowercase, collapse consecutive
 * whitespace into one space. A profession that is null, an empty string, or
 * whitespace only = invalid. A like-to-like flow (farmer to farmer) stays
 * VALID, consistent with Sankey semantics.
 *
 * Output:
 *   flows: array { from, to, count } from the parent profession to the child
 *   profession, ordered count DESC then tie from ASC then to ASC;
 *   totalFlows: sum of count across all flows;
 *   childrenWithFlow: number of children (entries) contributing at least one
 *   flow;
 *   childrenExcluded: number of children (entries) dropped.
 *
 * Strict indexed parsing pattern v333/v344/v346/v347 (prefix
 * occupation-inheritance): records not an array, entry not an object, childId
 * not a string, childId an empty string,
 * childProfession/fatherProfession/motherProfession of the wrong type (not a
 * string and not null) all THROW an indexed Error instead of being silently
 * filtered. Duplicate childId across entries is NOT deduped: every entry is
 * treated independently and still counts, consistent with v344 v346 v347.
 *
 * Deterministic: counts accumulate per (from, to) pair in a Map then sort by
 * count DESC, from ASC, to ASC, so input order does not affect the output
 * content. No randomness, no system clock, no I/O on the data path.
 */

export interface OccupationInheritanceRecord {
  childId: string
  childProfession: string | null
  fatherProfession: string | null
  motherProfession: string | null
}

export interface OccupationInheritanceFlow {
  from: string
  to: string
  count: number
}

export interface OccupationInheritanceResult {
  flows: OccupationInheritanceFlow[]
  totalFlows: number
  childrenWithFlow: number
  childrenExcluded: number
}

const ERROR_PREFIX = 'occupation-inheritance'

/**
 * Normalize case-folded per the v333 pattern: trim, lowercase, collapse
 * consecutive whitespace into a single space.
 */
function normalizeProfession(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * A valid profession = a string that is non-empty after normalization.
 * Returns the normalized form, or null when invalid.
 */
function normalizeValidProfession(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const normalized = normalizeProfession(raw)
  return normalized === '' ? null : normalized
}

/**
 * The profession field may only be a string or null; any other shape THROWS
 * an indexed Error, never a silent filter.
 */
function assertOptionalProfession(
  raw: unknown,
  index: number,
  field: string,
): void {
  if (raw !== null && typeof raw !== 'string') {
    throw new Error(
      `${ERROR_PREFIX}: entry at index ${index} ${field} must be a string or null`,
    )
  }
}

/** Add one flow from -> to in the nested Map. */
function addFlow(
  flowCounts: Map<string, Map<string, number>>,
  from: string,
  to: string,
): void {
  let inner = flowCounts.get(from)
  if (inner === undefined) {
    inner = new Map()
    flowCounts.set(from, inner)
  }
  inner.set(to, (inner.get(to) ?? 0) + 1)
}

/**
 * Flatten the nested Map into a flow array then sort count DESC, tie from
 * ASC, tie to ASC. The (from, to) pairs are unique so the result is fully
 * deterministic.
 */
function flattenSortedFlows(
  flowCounts: Map<string, Map<string, number>>,
): OccupationInheritanceFlow[] {
  const flows: OccupationInheritanceFlow[] = []
  flowCounts.forEach((inner, from) => {
    inner.forEach((count, to) => {
      flows.push({ from, to, count })
    })
  })
  return flows.sort((a, b) => {
    if (a.count !== b.count) return b.count - a.count
    if (a.from !== b.from) return a.from < b.from ? -1 : 1
    if (a.to !== b.to) return a.to < b.to ? -1 : 1
    return 0
  })
}

export function computeOccupationInheritance(
  records: unknown,
): OccupationInheritanceResult {
  if (!Array.isArray(records)) {
    throw new Error(`${ERROR_PREFIX}: input records must be an array`)
  }

  const flowCounts = new Map<string, Map<string, number>>()
  let childrenWithFlow = 0
  let childrenExcluded = 0

  records.forEach((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} is not an object`)
    }
    const record = entry as Record<string, unknown>
    if (typeof record.childId !== 'string') {
      throw new Error(
        `${ERROR_PREFIX}: entry at index ${index} childId must be a string`,
      )
    }
    if (record.childId.length === 0) {
      throw new Error(
        `${ERROR_PREFIX}: entry at index ${index} childId must not be an empty string`,
      )
    }
    assertOptionalProfession(record.childProfession, index, 'childProfession')
    assertOptionalProfession(record.fatherProfession, index, 'fatherProfession')
    assertOptionalProfession(record.motherProfession, index, 'motherProfession')

    const child = normalizeValidProfession(record.childProfession)
    if (child === null) {
      childrenExcluded += 1
      return
    }
    const father = normalizeValidProfession(record.fatherProfession)
    const mother = normalizeValidProfession(record.motherProfession)
    if (father === null && mother === null) {
      childrenExcluded += 1
      return
    }
    if (father !== null) addFlow(flowCounts, father, child)
    if (mother !== null) addFlow(flowCounts, mother, child)
    childrenWithFlow += 1
  })

  const flows = flattenSortedFlows(flowCounts)
  const totalFlows = flows.reduce((sum, flow) => sum + flow.count, 0)

  return { flows, totalFlows, childrenWithFlow, childrenExcluded }
}
