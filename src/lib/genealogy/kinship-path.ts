import type { KinshipGraph } from './kinship'
import type { KinshipKind } from './kinship-calc'

/** One hop in a kinship path: the target person plus its relation kind. */
export interface KinshipPathHop {
  personId: string
  kind: KinshipKind
}

/** Search result for a kinship path between two persons. */
export interface KinshipPathResult {
  found: boolean
  hops: KinshipPathHop[]
  linearity: 'langsung' | 'naik' | 'turun' | 'afinal'
}

/**
 * Linearity classification from the order of hops in the path.
 *
 * Exact definitions (locked by tests):
 * - "afinal": the path contains at least one partner hop. A relation that
 *   travels through marriage (mertua, menantu, besan) is an afinal relation
 *   under Indonesian kinship rules, regardless of the generation direction
 *   of the non-partner hops after it.
 * - "naik": no partner hop and no sibling hop, every hop goes up
 *   (parent/grandparent/ancestor).
 * - "turun": no partner hop and no sibling hop, every hop goes down
 *   (child/grandchild/descendant).
 * - "langsung": everything else: self, pure sibling hops (saudara),
 *   and mixed-direction collateral chains (cousins, older sibling's nephew).
 */
function classifyLinearity(
  hops: KinshipPathHop[],
): KinshipPathResult['linearity'] {
  if (hops.length === 0) {
    return 'langsung'
  }
  if (hops.length === 1 && hops[0].kind === 'self') {
    return 'langsung'
  }

  const naik = new Set<KinshipKind>(['parent', 'grandparent', 'ancestor'])
  const turun = new Set<KinshipKind>(['child', 'grandchild', 'descendant'])

  let adaPartner = false
  let adaSibling = false
  let adaNaik = false
  let adaTurun = false
  for (const hop of hops) {
    if (hop.kind === 'partner') {
      adaPartner = true
    } else if (hop.kind === 'sibling') {
      adaSibling = true
    } else if (naik.has(hop.kind)) {
      adaNaik = true
    } else if (turun.has(hop.kind)) {
      adaTurun = true
    }
  }

  if (adaPartner) {
    return 'afinal'
  }
  if (adaSibling) {
    return 'langsung'
  }
  if (adaNaik && !adaTurun) {
    return 'naik'
  }
  if (adaTurun && !adaNaik) {
    return 'turun'
  }
  return 'langsung'
}

function bandingkanId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/**
 * Find the shortest kinship path from fromId to toId over a
 * KinshipGraph (partner, child, parent, sibling hops).
 *
 * BFS level by level with a lexicographic personId tie-break so the
 * result is deterministic: nodes at the next level are visited in ID order, and
 * the path is stored for the first node that reaches it.
 *
 * Depth guard 64, kinship-calc pattern: a cyclic graph must not
 * cause an infinite loop.
 *
 * Pure: no side effects, output is only a function of the input.
 */
export function resolveKinshipPath(
  graph: KinshipGraph,
  fromId: string,
  toId: string,
): KinshipPathResult {
  const MAX_DEPTH = 64

  if (fromId === toId) {
    return {
      found: true,
      hops: [{ personId: fromId, kind: 'self' }],
      linearity: 'langsung',
    }
  }

  interface NodeFrontier {
    id: string
    path: KinshipPathHop[]
  }

  const visited = new Set<string>([fromId])
  let frontier: NodeFrontier[] = [{ id: fromId, path: [] }]

  for (let depth = 1; depth <= MAX_DEPTH; depth++) {
    // Collect the next-level candidates. The first node to reach
    // an ID wins its path (shortest BFS), tie-break by ID order.
    const kandidat = new Map<string, KinshipPathHop[]>()
    for (const node of frontier) {
      const tetangga: Array<{ id: string; kind: KinshipKind }> = []
      for (const p of graph.partners.get(node.id) ?? []) {
        tetangga.push({ id: p, kind: 'partner' })
      }
      for (const c of graph.childrenOf(node.id)) {
        tetangga.push({ id: c, kind: 'child' })
      }
      for (const p of graph.parentsOf(node.id)) {
        tetangga.push({ id: p, kind: 'parent' })
      }
      for (const s of graph.siblingsOf(node.id)) {
        tetangga.push({ id: s, kind: 'sibling' })
      }
      tetangga.sort((a, b) => bandingkanId(a.id, b.id))
      for (const t of tetangga) {
        if (visited.has(t.id) || kandidat.has(t.id)) {
          continue
        }
        kandidat.set(t.id, [
          ...node.path,
          { personId: t.id, kind: t.kind },
        ])
      }
    }
    if (kandidat.size === 0) {
      break
    }

    const jalur = kandidat.get(toId)
    if (jalur) {
      return {
        found: true,
        hops: jalur,
        linearity: classifyLinearity(jalur),
      }
    }

    for (const id of kandidat.keys()) {
      visited.add(id)
    }
    frontier = [...kandidat.entries()]
      .sort((a, b) => bandingkanId(a[0], b[0]))
      .map(([id, path]) => ({ id, path }))
  }

  return { found: false, hops: [], linearity: 'langsung' }
}
