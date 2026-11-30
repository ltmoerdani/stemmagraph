import type { PartnerRelation, RelationshipType } from './relationship'
export type { PartnerRelation, RelationshipType } from './relationship'
export type { GenealogicalEvent } from './event-model'
export { EVENT_TYPES, isEventType, makeEvent } from './event-model'
export { makePartnerRelation } from './relationship'

/** Child-to-parent link for buildKinshipGraph input. */
export interface ChildLink {
  childId: string
  parentId: string
  type: RelationshipType
}

/** Graph result: access relations through query functions, not raw structure. */
export interface KinshipGraph {
  /** Partners of each person; one person may have more than one partner. */
  partners: Map<string, string[]>
  parentsOf: (childId: string) => string[]
  childrenOf: (parentId: string) => string[]
  siblingsOf: (id: string) => string[]
  ancestorsOf: (id: string, maxDepth: number) => string[]
  descendantsOf: (id: string, maxDepth: number) => string[]
}

/**
 * Build a pure kinship graph from explicit input.
 *
 * Pure function: no server/prisma import, no global state, no
 * gender inference. Result order follows the stable input order
 * (insertion order, duplicate links automatically avoided), so calling
 * twice with the same input yields identical output.
 */
export function buildKinshipGraph(
  persons: Iterable<string>,
  partnerLinks: readonly PartnerRelation[],
  childLinks: readonly ChildLink[],
): KinshipGraph {
  const personSet = new Set(persons)

  const partners = new Map<string, string[]>()
  const parents = new Map<string, string[]>()
  const children = new Map<string, string[]>()

  const ensure = (m: Map<string, string[]>, k: string): string[] => {
    let v = m.get(k)
    if (!v) {
      v = []
      m.set(k, v)
    }
    return v
  }

  const pushUnique = (arr: string[], id: string): void => {
    if (!arr.includes(id)) {
      arr.push(id)
    }
  }

  for (const link of partnerLinks) {
    const [a, b] = link.partners
    if (a === b) {
      continue
    }
    pushUnique(ensure(partners, a), b)
    pushUnique(ensure(partners, b), a)
  }

  for (const link of childLinks) {
    if (link.childId === link.parentId) {
      continue
    }
    if (!personSet.has(link.childId) || !personSet.has(link.parentId)) {
      continue
    }
    pushUnique(ensure(parents, link.childId), link.parentId)
    pushUnique(ensure(children, link.parentId), link.childId)
  }

  const siblings = new Map<string, string[]>()
  for (const id of personSet) {
    // Siblings: share at least one parent, excluding the person themself.
    const sibs: string[] = []
    for (const p of parents.get(id) ?? []) {
      for (const c of children.get(p) ?? []) {
        if (c !== id) {
          pushUnique(sibs, c)
        }
      }
    }
    siblings.set(id, sibs)
  }

  // Deterministic BFS from one point, at most maxDepth levels.
  const walk = (
    start: string,
    edges: Map<string, string[]>,
    maxDepth: number,
  ): string[] => {
    const visited = new Set<string>([start])
    let frontier = [start]
    let depth = 0
    while (frontier.length > 0 && depth < maxDepth) {
      const next: string[] = []
      for (const node of frontier) {
        for (const nb of edges.get(node) ?? []) {
          if (!visited.has(nb)) {
            visited.add(nb)
            next.push(nb)
          }
        }
      }
      frontier = next
      depth += 1
    }
    visited.delete(start)
    return [...visited]
  }

  return {
    partners,
    parentsOf: (childId) => [...(parents.get(childId) ?? [])],
    childrenOf: (parentId) => [...(children.get(parentId) ?? [])],
    siblingsOf: (id) => [...(siblings.get(id) ?? [])],
    ancestorsOf: (id, maxDepth) => walk(id, parents, maxDepth),
    descendantsOf: (id, maxDepth) => walk(id, children, maxDepth),
  }
}
