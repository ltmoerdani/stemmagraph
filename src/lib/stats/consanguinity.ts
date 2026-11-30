/**
 * Consanguinity (v326 phase i): pure module for family demographic
 * statistics, pillar 2 of VISION-stemmagraph. Research anchor: PLOS ONE
 * Alvarez & Ceballos 2009 (inbreeding in European dynasties) plus Wikipedia
 * pedigree collapse. Sibling of divorce-widowhood.ts (v325) and
 * couple-age-gap.ts (v318).
 *
 * METRIC: spouse pairs within one union that share ancestors
 * (consanguineous). Different from v296 known-ancestors, which measures
 * ancestor completeness from a SINGLE root, and from v313
 * surname-marriage-matrix, which is NAME-based. v326 measures the blood
 * relation BETWEEN the two spouses of one union.
 *
 * DEFINITION (contract 7aecaf9):
 * - Per union with EXACTLY 2 distinct spouse ids: the generation distance
 * from each spouse to all ancestors including itself (self distance = 0,
 * walking up via parentEdges, BFS with a visited set per root).
 * - Common ancestor = intersection of the ancestor sets (including self).
 * - k = MINIMUM over all common ancestors c of dist(a,c)+dist(b,c). k >= 1
 * for spouses with different ids. k=1 parent-child, k=2 siblings, k=3
 * uncle-nephew, k=4 first cousins.
 * - proportionPct = 100*with/evaluated rounded to 1 decimal, evaluated 0 ->
 * 0. degreeCounts only holds k with count > 0 in ascending k order.
 * - Deterministic: union order follows the input, no random, no Date, no I/O.
 * An empty graph is valid and does NOT throw.
 */

import type { FamilyGraph } from '../genealogy/family-graph'

export interface ConsanguinityDegreeCount {
  /** Minimum combined distance via the common ancestor (k >= 1). */
  k: number
  count: number
}

export interface ConsanguinityResult {
  /** Union with exactly 2 distinct spouse ids (evaluated). */
  unionsEvaluated: number
  /** Union that does not qualify (not 2 spouses / identical ids). */
  unionsSkipped: number
  /** Evaluated union with at least one common ancestor. */
  unionsWithCommonAncestor: number
  /** 100 * with / evaluated, rounded to 1 decimal; 0 when nothing was evaluated. */
  proportionPct: number
  /** Only k with count > 0, in ascending k order. */
  degreeCounts: ConsanguinityDegreeCount[]
}

/** Build the child -> parent list map (input order, no duplicate parents). */
function buildParentMap(edges: FamilyGraph['parentEdges']): Map<string, string[]> {
  const map = new Map<string, string[]>()
  for (const edge of edges) {
    const list = map.get(edge.child)
    if (list === undefined) {
      map.set(edge.child, [...edge.parents])
    } else {
      for (const p of edge.parents) {
        if (!list.includes(p)) list.push(p)
      }
    }
  }
  return map
}

/**
 * Set of ancestors (including self) with the minimum generation distance. BFS
 * walks up via the parent map; visited is the key of the dist map so cycles
 * and duplicate paths are cut automatically (safe per root).
 */
function ancestorDistances(
  start: string,
  parents: Map<string, string[]>,
): Map<string, number> {
  const dist = new Map<string, number>([[start, 0]])
  const queue: string[] = [start]
  let head = 0
  while (head < queue.length) {
    const current = queue[head]
    head += 1
    const d = dist.get(current) as number
    for (const p of parents.get(current) ?? []) {
      if (!dist.has(p)) {
        dist.set(p, d + 1)
        queue.push(p)
      }
    }
  }
  return dist
}

/** Round to 1 decimal (v325 pattern). */
function round1(value: number): number {
  return Math.round(value * 10) / 10
}

/**
 * Union-level spousal consanguinity statistics. Empty input or no valid
 * union: zero result without throwing.
 */
export function analyzeConsanguinity(graph: FamilyGraph): ConsanguinityResult {
  const parents = buildParentMap(graph.parentEdges)
  const cache = new Map<string, Map<string, number>>()
  const degreeCountMap = new Map<number, number>()
  let unionsEvaluated = 0
  let unionsSkipped = 0
  let unionsWithCommonAncestor = 0

  for (const union of graph.unions) {
    const [a, b] = union.spouses
    if (union.spouses.length !== 2 || a === b) {
      unionsSkipped += 1
      continue
    }
    unionsEvaluated += 1

    let distA = cache.get(a)
    if (distA === undefined) {
      distA = ancestorDistances(a, parents)
      cache.set(a, distA)
    }
    let distB = cache.get(b)
    if (distB === undefined) {
      distB = ancestorDistances(b, parents)
      cache.set(b, distB)
    }

    let k: number | null = null
    for (const [anc, da] of distA) {
      const db = distB.get(anc)
      if (db !== undefined) {
        const total = da + db
        if (k === null || total < k) k = total
      }
    }

    if (k !== null) {
      unionsWithCommonAncestor += 1
      degreeCountMap.set(k, (degreeCountMap.get(k) ?? 0) + 1)
    }
  }

  const degreeCounts = [...degreeCountMap.entries()]
    .map(([k, count]) => ({ k, count }))
    .sort((x, y) => x.k - y.k)

  const proportionPct =
    unionsEvaluated === 0
      ? 0
      : round1((unionsWithCommonAncestor / unionsEvaluated) * 100)

  return {
    unionsEvaluated,
    unionsSkipped,
    unionsWithCommonAncestor,
    proportionPct,
    degreeCounts,
  }
}
