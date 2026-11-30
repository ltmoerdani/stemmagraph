/**
 * Partnership reach (v356 phase i): pure module for partnership graph
 * statistics, pillar 2 of VISION-stemmagraph. Open-source anchor
 * magicsunday/webtrees-statistics PartnershipChains.php (research 084,
 * accessed 22 Oct 2026): connected components of the couple graph with a
 * 3-person threshold, edges = degree divided by 2, hub by degree with
 * smallest-id tie-break, and path diameter via a deterministic double BFS
 * with lexicographic orientation normalization.
 *
 * No external imports, no I/O, no Date.now, no random: a pure transformation
 * of a couple array into statistics. Input order does not change the result:
 * traversal always starts from the smallest id in byte order and every tie is
 * broken by ascending byte order.
 *
 * Semantics:
 *   Strict indexed parser with prefix partnership-reach (pattern v355):
 *   payload not an array, pair not an object, pairId or a or b not a string,
 *   a equal to b, or a duplicate pairId THROWS an Error. Duplicate identical
 *   edges (the same a-b regardless of order) are silently deduped.
 *
 *   Connected components: iterative BFS with an explicit queue, only
 *   components with at least MIN_GROUP_SIZE 3 people are reported (a single
 *   couple is not a chain, anchor pattern). Component members are sorted by
 *   ascending byte order, the component list is sorted by member count
 *   descending, tie-break smallest xref.
 *
 *   longestChain: the diameter of the largest component via double BFS. The
 *   first BFS from the smallest member finds the farthest endpoint (tie-break
 *   smallest id), the second BFS runs from that endpoint, every path
 *   candidate at the maximum distance is reconstructed through a parent map,
 *   orientation is normalized (the path is compared with its reverse, keep
 *   the lexicographically smaller order), and among equal-length candidates
 *   the smallest id order is chosen. Cap MAX_CHAIN 100 as a reconstruction
 *   safety limit.
 */

export interface PartnershipPair {
  pairId: string
  a: string
  b: string
}

export interface PartnershipGroup {
  members: string[]
  edges: number
  hubId: string
  hubDegree: number
  longestChain: string[]
}

export interface PartnershipReachResult {
  largestGroup: PartnershipGroup | null
  componentCount: number
}

/** Minimum component member threshold to be reported (anchor MIN_GROUP_SIZE). */
const MIN_GROUP_SIZE = 3

/** Path length cap as a reconstruction safeguard (anchor MAX_CHAIN). */
const MAX_CHAIN = 100

interface Adjacency {
  neighbors: Map<string, string[]>
}

function buildAdjacency(pairs: PartnershipPair[]): Adjacency {
  if (!Array.isArray(pairs)) {
    throw new Error('partnership-reach[0]: input must be an array of pairs')
  }

  const neighbors = new Map<string, string[]>()
  const seenPairIds = new Set<string>()
  const seenEdges = new Set<string>()

  const addNeighbor = (from: string, to: string): void => {
    const list = neighbors.get(from)
    if (list === undefined) {
      neighbors.set(from, [to])
    } else {
      list.push(to)
    }
  }

  for (let i = 0; i < pairs.length; i += 1) {
    const pair = pairs[i] as unknown
    if (pair === null || typeof pair !== 'object') {
      throw new Error(`partnership-reach[${i}]: pair is not an object`)
    }
    const { pairId, a, b } = pair as Record<string, unknown>
    if (typeof pairId !== 'string' || typeof a !== 'string' || typeof b !== 'string') {
      throw new Error(`partnership-reach[${i}]: pairId, a, and b must be strings`)
    }
    if (a === b) {
      throw new Error(`partnership-reach[${i}]: a and b must not be equal`)
    }
    if (seenPairIds.has(pairId)) {
      throw new Error(`partnership-reach[${i}]: pairId duplikat`)
    }
    seenPairIds.add(pairId)

    const [low, high] = a <= b ? [a, b] : [b, a]
    const edgeKey = `${low}\u0000${high}`
    if (seenEdges.has(edgeKey)) {
      continue
    }
    seenEdges.add(edgeKey)
    addNeighbor(a, b)
    addNeighbor(b, a)
  }

  return { neighbors }
}

function degreeOf(adjacency: Adjacency, id: string): number {
  return adjacency.neighbors.get(id)?.length ?? 0
}

/** Collect one component via iterative BFS, return members sorted by ascending bytes. */
function collectComponent(
  adjacency: Adjacency,
  startId: string,
  visited: Set<string>,
): string[] {
  const members: string[] = []
  const queue: string[] = [startId]
  visited.add(startId)

  while (queue.length > 0) {
    const node = queue.shift() as string
    members.push(node)
    for (const neighbor of adjacency.neighbors.get(node) ?? []) {
      if (!visited.has(neighbor)) {
        visited.add(neighbor)
        queue.push(neighbor)
      }
    }
  }

  members.sort()
  return members
}

/** All components passing the threshold, ordered member count descending, tie smallest xref. */
function qualifyingComponents(adjacency: Adjacency): string[][] {
  const visited = new Set<string>()
  const components: string[][] = []
  const starts = Array.from(adjacency.neighbors.keys()).sort()
  for (const start of starts) {
    if (visited.has(start)) {
      continue
    }
    const members = collectComponent(adjacency, start, visited)
    if (members.length < MIN_GROUP_SIZE) {
      continue
    }
    components.push(members)
  }
  components.sort((left, right) => {
    if (right.length !== left.length) {
      return right.length - left.length
    }
    return (left[0] ?? '').localeCompare(right[0] ?? '')
  })
  return components
}

interface BfsResult {
  distance: Map<string, number>
  parent: Map<string, string>
  maxDistance: number
  farthest: string
}

/** Deterministic BFS: neighbours are visited in ascending byte order, farthest tie smallest id. */
function bfsDistances(adjacency: Adjacency, startId: string): BfsResult {
  const distance = new Map<string, number>([[startId, 0]])
  const parent = new Map<string, string>()
  const queue: string[] = [startId]
  let maxDistance = 0
  let farthest = startId

  while (queue.length > 0) {
    const node = queue.shift() as string
    const nodeDepth = distance.get(node) ?? 0
    const list = [...(adjacency.neighbors.get(node) ?? [])].sort()
    for (const neighbor of list) {
      if (distance.has(neighbor)) {
        continue
      }
      distance.set(neighbor, nodeDepth + 1)
      parent.set(neighbor, node)
      queue.push(neighbor)
      const depth = nodeDepth + 1
      if (depth > maxDistance || (depth === maxDistance && neighbor < farthest)) {
        maxDistance = depth
        farthest = neighbor
      }
    }
  }

  return { distance, parent, maxDistance, farthest }
}

function comparePaths(left: string[], right: string[]): number {
  const length = Math.max(left.length, right.length)
  for (let i = 0; i < length; i += 1) {
    const a = left[i] ?? ''
    const b = right[i] ?? ''
    if (a !== b) {
      return a < b ? -1 : 1
    }
  }
  return 0
}

/** Orientation normalization: the path is compared with its reverse, keep the smaller one. */
function orientPath(path: string[]): string[] {
  const reversed = [...path].reverse()
  return comparePaths(reversed, path) < 0 ? reversed : path
}

function reconstructPath(
  parent: Map<string, string>,
  startId: string,
  endId: string,
): string[] {
  const reversed: string[] = [endId]
  let current = endId
  while (current !== startId && parent.has(current) && reversed.length < MAX_CHAIN) {
    current = parent.get(current) as string
    reversed.push(current)
  }
  reversed.reverse()
  return reversed
}

/** Diameter path of one component via a deterministic double BFS following the anchor pattern. */
function componentDiameterPath(adjacency: Adjacency, members: string[]): string[] {
  const firstSweep = bfsDistances(adjacency, members[0] ?? '')
  const secondSweep = bfsDistances(adjacency, firstSweep.farthest)

  let best: string[] = []
  for (const [node, depth] of secondSweep.distance) {
    if (depth !== secondSweep.maxDistance) {
      continue
    }
    const candidate = orientPath(
      reconstructPath(secondSweep.parent, firstSweep.farthest, node),
    )
    if (
      candidate.length > best.length ||
      (candidate.length === best.length && comparePaths(candidate, best) < 0)
    ) {
      best = candidate
    }
  }
  return best
}

function buildGroup(adjacency: Adjacency, members: string[]): PartnershipGroup {
  let degreeSum = 0
  let hubId = members[0] ?? ''
  let hubDegree = -1
  for (const member of members) {
    degreeSum += degreeOf(adjacency, member)
    const degree = degreeOf(adjacency, member)
    if (degree > hubDegree || (degree === hubDegree && member < hubId)) {
      hubDegree = degree
      hubId = member
    }
  }
  return {
    members,
    edges: degreeSum / 2,
    hubId,
    hubDegree,
    longestChain: componentDiameterPath(adjacency, members),
  }
}

/**
 * Partnership reach statistics: the largest partnership component together
 * with its hub and longest chain, plus the count of all components that pass
 * the threshold. An empty input or no component passing the threshold returns
 * largestGroup null and componentCount 0 without throwing.
 */
export function computePartnershipReach(pairs: PartnershipPair[]): PartnershipReachResult {
  const adjacency = buildAdjacency(pairs)
  const components = qualifyingComponents(adjacency)
  if (components.length === 0) {
    return { largestGroup: null, componentCount: 0 }
  }
  return {
    largestGroup: buildGroup(adjacency, components[0]),
    componentCount: components.length,
  }
}
