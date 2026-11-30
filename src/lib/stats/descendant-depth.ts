/**
 * Descendant depth (v357 phase i): pure module for descendant-depth
 * statistics, pillar 2 of VISION-stemmagraph. Open-source anchor
 * magicsunday/webtrees-statistics GenerationDepth.php (wake-120 research,
 * accessed 22 Oct 2026): an individual's depth is the number of recorded
 * descendant generations below it, leaf 0, the parent of a child of depth 1
 * is depth 1, and so on.
 *
 * No external imports, no I/O, no Date.now, no random: a pure transformation
 * of a parentage edge array into a depth histogram. Input order does not
 * change the result: nodes are processed by ascending id byte order and each
 * node's children are sorted by ascending id.
 *
 * Semantics:
 *   depth(node) = 1 + the maximum depth of all its children; leaf = 0. Every
 *   node that appears in the graph (as child or parent) enters the histogram,
 *   including nodes that only act as a parent without a parent of their own.
 *
 *   Pedigree collapse (one child reachable through several paths): memoized
 *   longest-path so depth takes the LONGEST path, faithful to the anchor.
 *
 *   Cap: when a node's depth reaches maxDepth (default 100) the node is
 *   clamped to maxDepth and the flag capped = true (anchor: depth === cap
 *   counts as capped, including a legitimate chain that exactly reaches the
 *   cap). The DFS walk is protected by an on-path set so cycles terminate; a
 *   node on a cycle ends up clamped at the cap with capped true.
 *
 *   Strict indexed parser with prefix descendant-depth (pattern v349-v351):
 *   edges not an array, entry not an object, childId or parentId not a string
 *   or an empty string, options.maxDepth present but not an integer >= 1:
 *   THROWS an Error. Duplicate edges are silently deduped before the
 *   analysis.
 */

export interface DescendantEdge {
  childId: string
  parentId: string
}

export interface DescendantDepthResult {
  maxDepth: number
  distribution: Array<{ depth: number; count: number }>
  capped: boolean
  nodeCount: number
}

/** Default descendant-depth cap (anchor MAX_DEPTH). */
const DEFAULT_MAX_DEPTH = 100

/**
 * Compute the descendant-depth histogram for every node in the parentage
 * graph. Deterministic with respect to the input edge order.
 */
export function computeDescendantDepth(
  edges: DescendantEdge[],
  options?: { maxDepth?: number },
): DescendantDepthResult {
  if (!Array.isArray(edges)) {
    throw new Error('descendant-depth[0]: input must be an array of edges')
  }

  const maxDepth = parseMaxDepth(options)

  const childIds: string[] = []
  const parentIds: string[] = []
  const seen = new Set<string>()
  for (let i = 0; i < edges.length; i += 1) {
    const edge = edges[i] as unknown
    if (typeof edge !== 'object' || edge === null) {
      throw new Error(`descendant-depth[${i}]: edge is not an object`)
    }
    const candidate = edge as Partial<DescendantEdge>
    if (
      typeof candidate.childId !== 'string' ||
      typeof candidate.parentId !== 'string' ||
      candidate.childId.length === 0 ||
      candidate.parentId.length === 0
    ) {
      throw new Error(`descendant-depth[${i}]: childId and parentId must be non-empty strings`)
    }
    const key = `${candidate.childId}\u0000${candidate.parentId}`
    if (seen.has(key)) continue
    seen.add(key)
    childIds.push(candidate.childId)
    parentIds.push(candidate.parentId)
  }

  const nodes = Array.from(new Set([...childIds, ...parentIds])).sort()
  if (nodes.length === 0) {
    // Graph with no nodes: the maximum depth over an empty cache set = 0,
    // the distribution still has one depth-0 entry with count 0 (faithful to the anchor).
    return {
      maxDepth: 0,
      distribution: [{ depth: 0, count: 0 }],
      capped: false,
      nodeCount: 0,
    }
  }

  const childrenOf = new Map<string, string[]>()
  for (let i = 0; i < childIds.length; i += 1) {
    const parent = parentIds[i]
    const child = childIds[i]
    const list = childrenOf.get(parent)
    if (list) {
      if (!list.includes(child)) list.push(child)
    } else {
      childrenOf.set(parent, [child])
    }
  }
  for (const [parent, list] of childrenOf) {
    childrenOf.set(parent, [...list].sort())
  }

  const depthCache = new Map<string, number>()
  let anyCapped = false

  const resolveDepth = (node: string, onPath: Set<string>): number => {
    const cached = depthCache.get(node)
    if (cached !== undefined) return cached
    const kids = childrenOf.get(node)
    if (!kids || kids.length === 0) {
      depthCache.set(node, 0)
      return 0
    }
    if (onPath.has(node)) {
      // Cycle on the active path: clamp at the cap, the walk stays finite
      // (faithful to the anchor: on-path set prevents an infinite loop).
      depthCache.set(node, maxDepth)
      return maxDepth
    }
    onPath.add(node)
    let best = 0
    for (const child of kids) {
      const candidate = resolveDepth(child, onPath)
      if (candidate > best) best = candidate
    }
    onPath.delete(node)
    let depth = best + 1
    if (depth >= maxDepth) {
      depth = maxDepth
      anyCapped = true
    }
    depthCache.set(node, depth)
    return depth
  }

  for (const node of nodes) {
    resolveDepth(node, new Set<string>())
  }

  const histogram = new Map<number, number>()
  for (const node of nodes) {
    const depth = depthCache.get(node) as number
    histogram.set(depth, (histogram.get(depth) ?? 0) + 1)
  }

  let maxObserved = 0
  for (const node of nodes) {
    const depth = depthCache.get(node) as number
    if (depth > maxObserved) maxObserved = depth
  }
  const distribution: Array<{ depth: number; count: number }> = []
  for (let depth = 0; depth <= maxObserved; depth += 1) {
    distribution.push({ depth, count: histogram.get(depth) ?? 0 })
  }

  return {
    maxDepth: maxObserved,
    distribution,
    capped: anyCapped,
    nodeCount: nodes.length,
  }
}

function parseMaxDepth(options?: { maxDepth?: number }): number {
  if (options === undefined) return DEFAULT_MAX_DEPTH
  if (typeof options !== 'object' || options === null) {
    throw new Error('descendant-depth[options]: options is not an object')
  }
  const raw = (options as { maxDepth?: unknown }).maxDepth
  if (raw === undefined) return DEFAULT_MAX_DEPTH
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1) {
    throw new Error('descendant-depth[options]: maxDepth must be an integer >= 1')
  }
  return raw
}
