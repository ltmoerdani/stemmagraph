import type { KinshipGraph } from './kinship'

export type KinshipKind =
  | 'self'
  | 'partner'
  | 'parent'
  | 'child'
  | 'sibling'
  | 'grandparent'
  | 'grandchild'
  | 'parent-sibling'
  | 'sibling-child'
  | 'cousin'
  | 'ancestor'
  | 'descendant'
  | 'unrelated'
  | 'property'
  | 'pernikahan'

export interface RelationshipResult {
  kind: KinshipKind
  depth?: number
}

export interface RelatedPerson {
  personId: string
  kind: KinshipKind
  depth: number
}

/** BFS safety bound so a cycle-tainted graph cannot loop forever. */
const MAX_WALK_DEPTH = 64

/**
 * Canonical relation between two persons within a pure kinship graph.
 *
 * Pure function: reads the graph, no side effects. The check order
 * determines the kind when one person satisfies more than one category
 * (e.g. the father's wife who is also a grandmother: partner wins because it is
 * the shallowest depth and the most specific by genealogical convention).
 */
export function canonicalRelationship(
  graph: KinshipGraph,
  fromId: string,
  toId: string,
): RelationshipResult {
  if (fromId === toId) {
    return { kind: 'self', depth: 0 }
  }

  const parents = graph.parentsOf(fromId)
  const children = graph.childrenOf(fromId)
  const siblings = graph.siblingsOf(fromId)

  if ((graph.partners.get(fromId) ?? []).includes(toId)) {
    return { kind: 'partner', depth: 1 }
  }
  if (parents.includes(toId)) {
    return { kind: 'parent', depth: 1 }
  }
  if (children.includes(toId)) {
    return { kind: 'child', depth: 1 }
  }
  if (siblings.includes(toId)) {
    return { kind: 'sibling', depth: 1 }
  }

  const grandparents = parents.flatMap((p) => graph.parentsOf(p))
  if (grandparents.includes(toId)) {
    return { kind: 'grandparent', depth: 2 }
  }

  const grandchildren = children.flatMap((c) => graph.childrenOf(c))
  if (grandchildren.includes(toId)) {
    return { kind: 'grandchild', depth: 2 }
  }

  const parentSiblings = parents.flatMap((p) => graph.siblingsOf(p))
  if (parentSiblings.includes(toId)) {
    return { kind: 'parent-sibling', depth: 2 }
  }

  const siblingChildren = siblings.flatMap((s) => graph.childrenOf(s))
  if (siblingChildren.includes(toId)) {
    return { kind: 'sibling-child', depth: 2 }
  }

  const cousins = parentSiblings.flatMap((ps) => graph.childrenOf(ps))
  if (cousins.includes(toId)) {
    return { kind: 'cousin', depth: 2 }
  }

  // Great-grandparent and above: BFS through parents, actual depth computed.
  const ancestorDepth = walkDepth(graph.parentsOf, fromId, toId)
  if (ancestorDepth !== undefined) {
    return { kind: 'ancestor', depth: ancestorDepth }
  }

  // Great-grandchild and below: BFS through children, actual depth computed.
  const descendantDepth = walkDepth(graph.childrenOf, fromId, toId)
  if (descendantDepth !== undefined) {
    return { kind: 'descendant', depth: descendantDepth }
  }

  return { kind: 'unrelated' }
}

/**
 * Generation distance from origin to target along the edge selector (parents
 * or children), undefined when unreachable. Levels 1 and 2 are already
 * handled by the caller, so the relevant results start at 3.
 */
function walkDepth(
  edgesOf: (id: string) => string[],
  origin: string,
  target: string,
): number | undefined {
  const visited = new Set<string>([origin])
  let frontier = [origin]
  for (let depth = 1; depth <= MAX_WALK_DEPTH; depth += 1) {
    const next: string[] = []
    for (const node of frontier) {
      for (const nb of edgesOf(node)) {
        if (nb === target) {
          return depth
        }
        if (!visited.has(nb)) {
          visited.add(nb)
          next.push(nb)
        }
      }
    }
    if (next.length === 0) {
      return undefined
    }
    frontier = next
  }
  return undefined
}

/**
 * List of all other persons with their relation to fromId.
 *
 * Candidates are collected from the partner map keys and a four-way relation
 * BFS so every person in the connected component is covered; a genuinely
 * separate person is still counted when it appears as a partner map key.
 * Result order is deterministic: depth ascending, then personId alphabetical.
 */
export function listRelationships(
  graph: KinshipGraph,
  fromId: string,
): RelatedPerson[] {
  const persons = new Set<string>()
  for (const [key, vals] of graph.partners.entries()) {
    persons.add(key)
    for (const v of vals) {
      persons.add(v)
    }
  }

  const queue = [fromId]
  const seen = new Set<string>([fromId])
  while (queue.length > 0) {
    const curr = queue.shift() as string
    const neighbors = [
      ...(graph.partners.get(curr) ?? []),
      ...graph.parentsOf(curr),
      ...graph.childrenOf(curr),
      ...graph.siblingsOf(curr),
    ]
    for (const n of neighbors) {
      persons.add(n)
      if (!seen.has(n)) {
        seen.add(n)
        queue.push(n)
      }
    }
  }

  persons.delete(fromId)

  const results: RelatedPerson[] = []
  for (const personId of persons) {
    const rel = canonicalRelationship(graph, fromId, personId)
    results.push({
      personId,
      kind: rel.kind,
      depth: rel.depth ?? Number.MAX_SAFE_INTEGER,
    })
  }

  results.sort((a, b) => {
    if (a.depth !== b.depth) {
      return a.depth - b.depth
    }
    return a.personId < b.personId ? -1 : a.personId > b.personId ? 1 : 0
  })

  return results
}
