/**
 * Endogamy summary (v349 phase i): pure module for family endogamy
 * statistics. Research anchor: getEndogamySummary wt_statistic.php line 743.
 * Sibling of consanguinity.ts (v326) and the other stats modules.
 *
 * METRIC: the proportion of spouse pairs within one union that share
 * ancestors within a given generation depth (default 4).
 *
 * DEFINITION (contract drafts/kontrak-stg-v349-endogamy-summary):
 * - Testable union: exactly 2 distinct spouse ids and BOTH ids leave a
 * parentage trace (they appear as edge.child in parentEdges). An id without a
 * parentage trace is not testable.
 * - Ancestors including self per spouse: BFS walks up via the child ->
 * parents map (dedup parents per child), self distance = 0, visited per root
 * so cycles and duplicate paths are cut.
 * - Shared union: there is a common ancestor c with distA(c) + distB(c) <=
 * maxDepth.
 * - proportionPct = 100 * shared / testable rounded to 1 decimal, testable 0
 * -> 0.
 * - Strict indexed input validation, prefix endogamy-summary.
 * - Deterministic: no I/O, no Date, no random. An empty graph or no valid
 * union yields a zero result without throwing.
 */

import type { FamilyGraph, ParentEdge, UnionNode } from '../genealogy/family-graph'

const ERROR_PREFIX = 'endogamy-summary'
const DEFAULT_MAX_DEPTH = 4

export interface EndogamySummaryResult {
  /** Union with 2 distinct spouses that leave a parentage trace. */
  testable: number
  /** Testable union that has a common ancestor within maxDepth. */
  shared: number
  /** 100 * shared / testable, rounded to 1 decimal; 0 when nothing is testable. */
  proportionPct: number
  /** Effective generation depth limit (default 4). */
  maxDepth: number
}

export interface EndogamySummaryOptions {
  /** Generation depth limit, integer >= 1, default 4. */
  maxDepth?: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Build the child -> parent list map (input order, no duplicate parents). */
function buildParentMap(edges: ParentEdge[]): Map<string, string[]> {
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
 * walks up via the parent map; the dist map keys act as visited so cycles and
 * duplicate paths are cut automatically (safe per root).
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

/**
 * Union-level spousal endogamy summary. Empty input or no valid union: zero
 * result without throwing.
 */
export function analyzeEndogamy(
  graph: FamilyGraph,
  options?: EndogamySummaryOptions,
): EndogamySummaryResult {
  if (!isRecord(graph)) {
    throw new Error(`${ERROR_PREFIX}: graph must be an object`)
  }
  if (!Array.isArray(graph.personIds)) {
    throw new Error(`${ERROR_PREFIX}: graph.personIds must be an array`)
  }
  if (!Array.isArray(graph.unions)) {
    throw new Error(`${ERROR_PREFIX}: graph.unions must be an array`)
  }
  if (!Array.isArray(graph.parentEdges)) {
    throw new Error(`${ERROR_PREFIX}: graph.parentEdges must be an array`)
  }

  const maxDepth = options?.maxDepth ?? DEFAULT_MAX_DEPTH
  if (!Number.isInteger(maxDepth) || maxDepth < 1) {
    throw new Error(
      `${ERROR_PREFIX}: options.maxDepth must be an integer >= 1, received ${String(options?.maxDepth)}`,
    )
  }

  const rawUnions = graph.unions as unknown[]
  for (let i = 0; i < rawUnions.length; i += 1) {
    const raw = rawUnions[i]
    if (!isRecord(raw)) {
      throw new Error(`${ERROR_PREFIX}: union index ${i} is not an object`)
    }
    if (!Array.isArray(raw.spouses)) {
      throw new Error(`${ERROR_PREFIX}: union index ${i} spouses must be an array`)
    }
    const spouses = raw.spouses as unknown[]
    for (let j = 0; j < spouses.length; j += 1) {
      const s = spouses[j]
      if (typeof s !== 'string' || s.length === 0) {
        throw new Error(
          `${ERROR_PREFIX}: union index ${i} spouse index ${j} must be a non-empty string`,
        )
      }
    }
  }

  const rawEdges = graph.parentEdges as unknown[]
  for (let i = 0; i < rawEdges.length; i += 1) {
    const raw = rawEdges[i]
    if (!isRecord(raw)) {
      throw new Error(`${ERROR_PREFIX}: parentEdges index ${i} is not an object`)
    }
    if (typeof raw.child !== 'string' || raw.child.length === 0) {
      throw new Error(
        `${ERROR_PREFIX}: parentEdges index ${i} child must be a non-empty string`,
      )
    }
    if (!Array.isArray(raw.parents)) {
      throw new Error(`${ERROR_PREFIX}: parentEdges index ${i} parents must be an array`)
    }
    const parentsList = raw.parents as unknown[]
    for (let j = 0; j < parentsList.length; j += 1) {
      if (typeof parentsList[j] !== 'string') {
        throw new Error(
          `${ERROR_PREFIX}: parentEdges index ${i} parents index ${j} must be a string`,
        )
      }
    }
  }

  const parents = buildParentMap(graph.parentEdges as ParentEdge[])
  const cache = new Map<string, Map<string, number>>()
  let testable = 0
  let shared = 0

  for (const union of graph.unions as UnionNode[]) {
    const [a, b] = union.spouses
    if (union.spouses.length !== 2 || a === b) continue
    if (!parents.has(a) || !parents.has(b)) continue
    testable += 1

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

    for (const [anc, da] of distA) {
      const db = distB.get(anc)
      if (db !== undefined && da + db <= maxDepth) {
        shared += 1
        break
      }
    }
  }

  const proportionPct =
    testable === 0 ? 0 : Math.round(((100 * shared) / testable) * 10) / 10

  return { testable, shared, proportionPct, maxDepth }
}
