/**
 * Family islands (v358 phase i): pure module for family island statistics,
 * pillar 2 of VISION-stemmagraph. Open-source anchor
 * magicsunday/webtrees-statistics (wake-120 research, accessed 22 Oct 2026):
 * connected components over the statistics graph. There is no explicit
 * FamilyIslands module in the anchor repo: a PM derivation from the same
 * graph-statistics method, the same derivation precedent as v356
 * PartnershipChains and v357 GenerationDepth.
 *
 * No external imports, no I/O, no Date.now, no random: a pure transformation
 * of a parentage edge array into island statistics. Input order does not
 * change the result: BFS traversal always starts from the smallest unvisited
 * id in byte order and each node's neighbours are sorted by ascending id.
 *
 * Semantics:
 *   An island = a connected component in the UNDIRECTED graph of parentage
 *   edges (childId-parentId). Two nodes are connected when they are linked
 *   directly or transitively through parentage edges in either direction:
 *   grandparent, parent, child, and grandchild stay in one island even though
 *   the edge direction is consistently child-to-parent.
 *
 *   Duplicate edges and opposite-direction edges are deduped before the
 *   analysis (pattern v282 and v357): child-parent and parent-child for the
 *   same id pair count as one undirected edge.
 *
 *   Nodes only appear from edges, so every node has at least one edge and the
 *   minimum island size is 2.
 *
 *   Strict indexed parser with prefix family-islands (pattern v349-v357):
 *   edges not an array, entry not an object, childId or parentId not a string
 *   or an empty string: THROWS an indexed Error. There are no options in this
 *   goal.
 */

export interface ParentageEdge {
  childId: string
  parentId: string
}

export interface FamilyIslandsResult {
  /** Number of islands (connected components); a graph with no nodes = 0. */
  islandCount: number
  /** Size of the largest island; 0 when there is none. */
  largestIslandSize: number
  /** Island size histogram, in ascending size order, with no zero-count entries. */
  distribution: Array<{ size: number; count: number }>
  /** All unique nodes from the edges. */
  nodeCount: number
}

/** Normalized undirected edge key separator (absent from the ids). */
const EDGE_KEY_SEPARATOR = '\u0000'

interface Adjacency {
  neighbors: Map<string, string[]>
}

/**
 * Strictly validate the edges and build the undirected adjacency after
 * dedupe. Edge keys are normalized lexicographically so duplicates and
 * opposite directions collapse onto the same key.
 */
function parseAndBuildAdjacency(edges: ParentageEdge[]): Adjacency {
  if (!Array.isArray(edges)) {
    throw new Error('family-islands[0]: input must be an array of edges')
  }

  const neighbors = new Map<string, string[]>()
  const seenEdges = new Set<string>()

  for (let i = 0; i < edges.length; i += 1) {
    const entry = edges[i] as unknown
    if (entry === null || typeof entry !== 'object') {
      throw new Error(`family-islands[${i}]: entry must be an edge object`)
    }

    const childId: unknown = (entry as { childId?: unknown }).childId
    const parentId: unknown = (entry as { parentId?: unknown }).parentId
    if (typeof childId !== 'string' || childId === '') {
      throw new Error(`family-islands[${i}]: childId must be a non-empty string`)
    }
    if (typeof parentId !== 'string' || parentId === '') {
      throw new Error(`family-islands[${i}]: parentId must be a non-empty string`)
    }

    const key =
      childId < parentId
        ? `${childId}${EDGE_KEY_SEPARATOR}${parentId}`
        : `${parentId}${EDGE_KEY_SEPARATOR}${childId}`
    if (seenEdges.has(key)) {
      continue
    }
    seenEdges.add(key)

    const childList = neighbors.get(childId)
    if (childList === undefined) {
      neighbors.set(childId, [parentId])
    } else {
      childList.push(parentId)
    }

    const parentList = neighbors.get(parentId)
    if (parentList === undefined) {
      neighbors.set(parentId, [childId])
    } else {
      parentList.push(childId)
    }
  }

  for (const list of neighbors.values()) {
    list.sort()
  }

  return { neighbors }
}

/**
 * Compute family island statistics from the parentage edges. Deterministic
 * with respect to the input edge order.
 */
export function computeFamilyIslands(edges: ParentageEdge[]): FamilyIslandsResult {
  const { neighbors } = parseAndBuildAdjacency(edges)

  const nodeIds = [...neighbors.keys()].sort()
  const visited = new Set<string>()
  const islandSizes: number[] = []

  for (const start of nodeIds) {
    if (visited.has(start)) {
      continue
    }

    // Iterative BFS: start from the smallest unvisited id,
    // neighbours are already sorted by ascending id since the adjacency was built.
    let size = 0
    const queue: string[] = [start]
    visited.add(start)
    let head = 0
    while (head < queue.length) {
      const current = queue[head]
      head += 1
      size += 1
      for (const next of neighbors.get(current) ?? []) {
        if (!visited.has(next)) {
          visited.add(next)
          queue.push(next)
        }
      }
    }
    islandSizes.push(size)
  }

  const sizeHistogram = new Map<number, number>()
  let largestIslandSize = 0
  for (const size of islandSizes) {
    sizeHistogram.set(size, (sizeHistogram.get(size) ?? 0) + 1)
    if (size > largestIslandSize) {
      largestIslandSize = size
    }
  }

  const distribution = [...sizeHistogram.entries()]
    .map(([size, count]) => ({ size, count }))
    .sort((a, b) => a.size - b.size)

  return {
    islandCount: islandSizes.length,
    largestIslandSize,
    distribution,
    nodeCount: nodeIds.length,
  }
}
