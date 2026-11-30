import type { Connection } from '@xyflow/react';
import type { FamilyMember } from '../../types/family';

/**
 * BUG 1: the meaning of a line produced by a user drag on the canvas.
 *
 * Previously onConnect only called addEdge on local React Flow state,
 * so the drawn line disappeared on the next layout recompute
 * (setEdges(initialEdges)) and never reached the adapter. This module
 * translates handle → relation intent purely (without React) so it can be
 * tested separately and does not add non-component exports to the component file.
 */

/** The relation types that can be born from a line drag on the canvas. */
export type ConnectIntentType = 'parent' | 'spouse' | 'sibling';

/** Result of handle → relation translation. memberId = parent for type parent. */
export interface ConnectIntent {
  memberId: string;
  relatedId: string;
  type: ConnectIntentType;
}

/**
 * Translate one Connection into a relation intent (pure, easy to test).
 *
 * Rules (aligned with the top-down TB layout):
 * - source bottom handle -> the source is the target parent
 * - source top handle -> the target is the source parent
 * - left/right handle -> spouse
 * - unrecognized handle (null, e.g. an old node without id) -> source as target parent
 */
export const resolveConnectIntent = (
  connection: Pick<Connection, 'source' | 'target' | 'sourceHandle'>
): ConnectIntent | null => {
  const { source, target, sourceHandle } = connection;
  if (!source || !target || source === target) return null;

  switch (sourceHandle) {
    case 'bottom':
      return { memberId: source, relatedId: target, type: 'parent' };
    case 'top':
      return { memberId: target, relatedId: source, type: 'parent' };
    case 'left':
    case 'right':
      return { memberId: source, relatedId: target, type: 'spouse' };
    default:
      return { memberId: source, relatedId: target, type: 'parent' };
  }
};

/**
 * Detect a relation that already exists for the same pair (BUG 1 dedup).
 * The reference is the same as createFamilyEdgeSpecs(): spouseIds for the marriage
 * edge, parentIds for the parentChild edge, siblingIds/shared parent for the
 * sibling edge. Without this check, one pair could get two marriage edges.
 */
export const hasExistingRelation = (
  membersById: Map<string, FamilyMember>,
  intent: ConnectIntent
): boolean => {
  const { memberId, relatedId, type } = intent;
  const member = membersById.get(memberId);
  const related = membersById.get(relatedId);
  if (!member || !related) return false;

  const isSpouseOf = (a: FamilyMember, b: FamilyMember): boolean =>
    (a.spouseIds ?? []).includes(b.id) || a.spouseId === b.id;

  switch (type) {
    case 'spouse':
      return isSpouseOf(member, related) || isSpouseOf(related, member);
    case 'parent':
      // parentChild edge convention: memberId = parent, relatedId = child.
      return (related.parentIds ?? []).includes(memberId);
    case 'sibling': {
      if (
        (member.siblingIds ?? []).includes(relatedId) ||
        (related.siblingIds ?? []).includes(memberId)
      ) {
        return true;
      }
      const memberParents = new Set(member.parentIds ?? []);
      return (related.parentIds ?? []).some((parentId) => memberParents.has(parentId));
    }
    default:
      return false;
  }
};
