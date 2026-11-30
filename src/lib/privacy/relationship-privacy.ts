/**
 * Relationship-based privacy phase i: member visibility resolution based on
 * the viewer's relation to the member, combined with the existing
 * privacyStatus consent.
 *
 * A PURE module: no external imports, no side effects, easy to test.
 * Phase i WITHOUT wiring: the API/UI read-path consumers are the next serial goal.
 *
 * Product direction: VISION-stemmagraph gap 3, relationship-based privacy.
 * VISION notes that even Gramps Web lacks this pattern, making it an
 * opportunity to lead the category. The foundation used: the
 * FamilyMember.privacyStatus column ('shared'/'private'), the phase 1 privacy
 * export gate (exportPrivacyGate.ts), and the assume-living safe default
 * (living-privacy.ts).
 *
 * Phase i design decisions:
 * - Core kin = partner, child, parent. They may see the name of a living
 *   member who has not consented yet; details stay redacted.
 * - sibling is NOT core kin in phase i: same generation means a wider kin
 *   reach and a higher leak risk. Loosen it through a later goal, not here.
 * - A NULL or unknown privacyStatus on a living member is treated as
 *   'private'. The safe default is consistent with living-privacy.ts and
 *   exportPrivacyGate.ts.
 */

export type ViewerRelation = 'self' | 'partner' | 'child' | 'parent' | 'sibling' | 'other'

export interface RelationshipPrivacyInput {
  /** The viewer's relation to the member being viewed. */
  viewerRelation: ViewerRelation
  /** The member's consent status. null/undefined means not recorded yet. */
  privacyStatus?: 'shared' | 'private' | null
  /** The member is living or deceased. */
  isAlive: boolean
}

export type RelationshipVisibility = 'full' | 'name-only' | 'hidden'

/**
 * v441 phase 1: default relationship-distance limit for the member detail read
 * path. An exportable constant; per-family configuration is NOT built in this
 * phase.
 */
export const DEFAULT_RELATIONSHIP_DISTANCE_LIMIT = 2

/**
 * v441 phase 1: hard iteration guard for the bidirectional BFS. Going past the
 * guard means treated as not connected.
 */
export const RELATIONSHIP_DISTANCE_MAX_STEPS = 12

/** Minimum relationship row shape for the distance graph (prisma subset). */
export interface RelationshipDistanceEdge {
  memberId: string
  relatedId: string
  type: string
}

/**
 * Minimum relationship distance between two members on the family graph from a
 * list of relationships (all system relationship types: parent, child, spouse,
 * sibling, etc.; each row is treated as an undirected edge).
 *
 * Bidirectional BFS: a separate visited set per direction (forward from A,
 * backward from B), alternating expansion, stopping when the frontiers meet.
 * A hard iteration guard of at most RELATIONSHIP_DISTANCE_MAX_STEPS steps; past
 * the guard means treated as not connected (null). A cyclic graph is safe
 * because visited prevents loops.
 *
 * Return: 0 = self, 1 = direct parent/child/spouse, etc.
 * null = not connected, empty id, or beyond the step guard.
 */
export function calculateRelationshipDistance(
  relationships: RelationshipDistanceEdge[],
  startId: string | null | undefined,
  targetId: string | null | undefined,
  maxSteps: number = RELATIONSHIP_DISTANCE_MAX_STEPS,
): number | null {
  if (!startId || !targetId) return null
  if (startId === targetId) return 0
  if (!relationships || relationships.length === 0) return null

  const limit = Math.min(maxSteps, RELATIONSHIP_DISTANCE_MAX_STEPS)

  // Undirected adjacency: parent/child/spouse/sibling are all edges.
  const adj = new Map<string, Set<string>>()
  for (const r of relationships) {
    if (!r.memberId || !r.relatedId) continue
    if (!adj.has(r.memberId)) adj.set(r.memberId, new Set())
    if (!adj.has(r.relatedId)) adj.set(r.relatedId, new Set())
    adj.get(r.memberId)!.add(r.relatedId)
    adj.get(r.relatedId)!.add(r.memberId)
  }

  if (!adj.has(startId) || !adj.has(targetId)) return null

  const forwardQueue: string[] = [startId]
  const backwardQueue: string[] = [targetId]

  // Separate visited per direction: distance from each end.
  const forwardVisited = new Map<string, number>()
  const backwardVisited = new Map<string, number>()

  forwardVisited.set(startId, 0)
  backwardVisited.set(targetId, 0)

  let steps = 0

  while (forwardQueue.length > 0 && backwardQueue.length > 0) {
    if (steps >= limit) return null
    steps++

    // Expand forward one level from A.
    const forwardNext: string[] = []
    for (const curr of forwardQueue) {
      const d = forwardVisited.get(curr) as number
      const neighbors = adj.get(curr)
      if (!neighbors) continue
      for (const n of neighbors) {
        if (backwardVisited.has(n)) {
          const total = d + 1 + (backwardVisited.get(n) as number)
          return total <= limit ? total : null
        }
        if (!forwardVisited.has(n) && d + 1 <= limit) {
          forwardVisited.set(n, d + 1)
          forwardNext.push(n)
        }
      }
    }
    forwardQueue.length = 0
    forwardQueue.push(...forwardNext)

    if (forwardQueue.length === 0 && backwardQueue.length === 0) break

    // Expand backward one level from B.
    const backwardNext: string[] = []
    for (const curr of backwardQueue) {
      const d = backwardVisited.get(curr) as number
      const neighbors = adj.get(curr)
      if (!neighbors) continue
      for (const n of neighbors) {
        if (forwardVisited.has(n)) {
          const total = d + 1 + (forwardVisited.get(n) as number)
          return total <= limit ? total : null
        }
        if (!backwardVisited.has(n) && d + 1 <= limit) {
          backwardVisited.set(n, d + 1)
          backwardNext.push(n)
        }
      }
    }
    backwardQueue.length = 0
    backwardQueue.push(...backwardNext)

    if (steps >= limit) return null
  }

  return null
}

/**
 * Resolution rules, evaluated in order, earlier rules win:
 *
 * 1. viewerRelation 'self' is ALWAYS 'full'. The data owner sees their own
 *    data unconditionally.
 * 2. isAlive false is ALWAYS 'full'. Deceased members are not affected;
 *    consistent with exportPrivacyGate which only redacts living members.
 * 3. privacyStatus 'shared' is ALWAYS 'full'. Explicit consent wins over any
 *    relationship rule.
 * 4. Remaining living members (private or not recorded):
 *    - partner, child, parent: 'name-only'. Core kin may know the identity;
 *      details stay redacted until consent.
 *    - sibling, other: 'hidden'. The non-core set is wider, safety first.
 * 5. A null/undefined privacyStatus on a living member is treated as
 *    'private' (already covered by rule 4).
 * 6. An unknown privacyStatus value is treated as 'private'.
 */
export function resolveRelationshipVisibility(
  input: RelationshipPrivacyInput,
): RelationshipVisibility {
  if (input.viewerRelation === 'self') return 'full'
  if (!input.isAlive) return 'full'
  if (input.privacyStatus === 'shared') return 'full'

  // Remaining living members: private, null, undefined, or an unknown value
  // all fall to the same conservative path.
  if (
    input.viewerRelation === 'partner' ||
    input.viewerRelation === 'child' ||
    input.viewerRelation === 'parent'
  ) {
    return 'name-only'
  }

  return 'hidden'
}
