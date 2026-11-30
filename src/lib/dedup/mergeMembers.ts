/**
 * Merge duplicate members, pure decision logic (v390 phase 1).
 *
 * This module does NOT touch the database: every function takes plain data
 * (already-read prisma row shapes) and returns a decision or a transformation
 * plan. Transactional execution lives in server/index.ts
 * (POST /api/v1/trees/:treeId/members/:memberId/merge).
 *
 * Core rules per GOAL v390:
 * - FamilyRelationship rows pointing at the duplicate are rewired to the
 *   primary with double-row dedup (identical relationship pairs are not
 *   duplicated);
 * - duplicate facts (GenealogyEvent) are moved/assigned to the primary without
 *   overwriting existing values (conflicts are left with both alive);
 * - the duplicate is marked with mergedIntoId + mergedAt with no row deletion;
 * - guards: self, already merged, parent-child cycle.
 * Deterministic, no I/O, no dependencies.
 */

/** Minimal relationship row shape required by the merge planner. */
export interface MergeRelRow {
  id: string;
  memberId: string;
  relatedId: string;
  type: string;
}

/** Minimal event row shape required by the merge planner. */
export interface MergeEventRow {
  id: string;
  memberId: string;
  type: string;
}

/**
 * Check for a parent-child cycle: whether `candidateId` is an ancestor of or a
 * direct descendant of the primary in the FamilyRelationship parent graph.
 *
 * Type semantics follow the repo contract (server/index.ts v284): type 'parent'
 * means memberId is the parent of relatedId; 'child' is the inverse. Traverses
 * both ways from the primary over parent/child edges (dedup per node).
 */
export function isParentChildConnected(
  primaryId: string,
  candidateId: string,
  rels: MergeRelRow[],
): boolean {
  const adjacency = new Map<string, string[]>();
  const push = (from: string, to: string): void => {
    const list = adjacency.get(from);
    if (list) list.push(to);
    else adjacency.set(from, [to]);
  };
  for (const r of rels) {
    if (r.type === 'parent') {
      push(r.memberId, r.relatedId); // memberId is the parent of relatedId
      push(r.relatedId, r.memberId); // inverse for two-way traversal
    } else if (r.type === 'child') {
      push(r.relatedId, r.memberId); // relatedId is the child: parent side
      push(r.memberId, r.relatedId); // memberId is the child: child side
    }
  }
  // BFS from the primary, looking for the candidate. Multi-hop is deliberate:
  // merging a distant or a direct ancestor both damages the parent-child graph.
  const visited = new Set<string>([primaryId]);
  const queue = [primaryId];
  while (queue.length > 0) {
    const cur = queue.shift() as string;
    for (const nxt of adjacency.get(cur) ?? []) {
      if (nxt === candidateId) return true;
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }
  return false;
}

/**
 * Canonical key for one relationship, used for post-rewire dedup. Parent/child
 * are exact inverses under the repo contract (type 'parent' = memberId is the
 * parent, 'child' is the inverse), so K->P parent and P->K child are two rows
 * expressing the same relationship and must be treated as identical.
 * Spouse is symmetric (direction does not matter). Other types are used as-is.
 */
function canonicalRelKey(memberId: string, relatedId: string, type: string): string {
  if (type === 'parent') return `pc:${memberId}>${relatedId}`;
  if (type === 'child') return `pc:${relatedId}>${memberId}`;
  if (type === 'spouse') return `spouse:${[memberId, relatedId].sort().join('~')}`;
  return `t:${type}:${memberId}>${relatedId}`;
}

/**
 * Relationship rewire plan: every relationship pointing at the duplicate is
 * redirected to the primary, and rows identical (canonical, see
 * canonicalRelKey) to a row that stays alive are dropped from the update plan
 * (double-row dedup, including parent/child mirror pairs and two-way spouse).
 *
 * Return:
 * - rewire: ids of relationships to update (only one side points at the
 *   duplicate; relationships between the primary and the duplicate itself are deleted).
 * - delete: ids of relationships to delete (primary<->duplicate edge, or a
 *   relationship that becomes a canonical duplicate of another row).
 */
export interface RewirePlan {
  rewire: string[];
  delete: string[];
}

export function planRelationshipRewire(
  duplicateId: string,
  primaryId: string,
  rels: MergeRelRow[],
): RewirePlan {
  const rewire: string[] = [];
  const del: string[] = [];
  // canonical keys of live rows (not touching the duplicate) for dedup.
  const liveKeys = new Set<string>();
  for (const r of rels) {
    if (r.memberId !== duplicateId && r.relatedId !== duplicateId) {
      liveKeys.add(canonicalRelKey(r.memberId, r.relatedId, r.type));
    }
  }
  for (const r of rels) {
    if (r.memberId === duplicateId && r.relatedId === duplicateId) {
      // impossible by domain, but answered consistently: delete.
      del.push(r.id);
      continue;
    }
    if (r.memberId !== duplicateId && r.relatedId !== duplicateId) continue;
    // primary<->duplicate relationship: internal merge edge, delete.
    if (r.memberId === primaryId || r.relatedId === primaryId) {
      del.push(r.id);
      continue;
    }
    // one side points at the duplicate: point it at the primary.
    const nextMemberId = r.memberId === duplicateId ? primaryId : r.memberId;
    const nextRelatedId = r.relatedId === duplicateId ? primaryId : r.relatedId;
    const key = canonicalRelKey(nextMemberId, nextRelatedId, r.type);
    if (liveKeys.has(key)) {
      del.push(r.id); // duplicate row (exact or mirror) after the rewire, delete.
    } else {
      liveKeys.add(key);
      rewire.push(r.id);
    }
  }
  return { rewire, delete: del };
}

/**
 * Plan to reassign facts (GenealogyEvent) from the duplicate to the primary.
 * GOAL rule: without overwriting existing values; conflicts are left with both
 * alive on the primary side. Every duplicate event is moved (memberId swapped),
 * nothing is deleted or has its contents changed.
 */
export function planEventReassign(events: MergeEventRow[]): string[] {
  return events.map((e) => e.id);
}
