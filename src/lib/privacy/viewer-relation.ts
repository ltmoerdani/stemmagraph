/**
 * Resolve the viewer's relation to one target member, based on email.
 * A PURE module: no external imports, no side effects.
 *
 * First-hand feasibility foundation (16 Oct 2026):
 * - There is no linkage column from User to FamilyMember in the schema; the
 *   viewer identity is matched through email (FamilyMember.email vs User.email).
 * - The relationship type values the system actually uses (src/types/family.ts
 *   RelationshipType): 'parent' | 'child' | 'spouse' | 'sibling' |
 *   'grandparent' | 'grandchild'. The contract speaks of partner; it is mapped
 *   from 'spouse' because the real data uses spouse (exportGedcom70.ts line 15).
 * - Relationship row direction (exportGedcom70.ts lines 16-18):
 *   type 'parent' = memberId is the parent of relatedId;
 *   type 'child'  = memberId is the child of relatedId (inverse);
 *   type 'spouse' = symmetric.
 *
 * Conservative decisions:
 * - An empty email, no match, or ambiguity (more than one member with the same
 *   email) = 'other'.
 * - An unknown type value (including grandparent/grandchild) is ignored.
 * - When several relationships connect the viewer and the target, the core
 *   priority is: partner > parent > child > sibling.
 */

import type { ViewerRelation } from './relationship-privacy';

export interface ViewerMemberRef {
  id: string;
  email?: string | null;
}

export interface ViewerRelationshipRef {
  memberId: string;
  relatedId: string;
  type: string;
}

export interface ResolveViewerRelationInput {
  viewerEmail?: string | null;
  members: ViewerMemberRef[];
  relationships: ViewerRelationshipRef[];
  targetMemberId: string;
}

function normalizeEmail(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

export function resolveViewerRelation(input: ResolveViewerRelationInput): ViewerRelation {
  const viewerEmail = normalizeEmail(input.viewerEmail);
  if (!viewerEmail) return 'other';

  const matches = input.members.filter(
    (m) => normalizeEmail(m.email) === viewerEmail,
  );
  if (matches.length !== 1) return 'other'; // no match or ambiguous
  const viewerId = matches[0].id;
  if (viewerId === input.targetMemberId) return 'self';

  const relations: ViewerRelation[] = [];
  for (const rel of input.relationships) {
    const connects =
      (rel.memberId === viewerId && rel.relatedId === input.targetMemberId) ||
      (rel.memberId === input.targetMemberId && rel.relatedId === viewerId);
    if (!connects) continue;

    switch (rel.type) {
      case 'spouse':
        relations.push('partner');
        break;
      case 'sibling':
        relations.push('sibling');
        break;
      case 'parent':
        // memberId is the parent of relatedId.
        relations.push(rel.memberId === viewerId ? 'parent' : 'child');
        break;
      case 'child':
        // memberId is the child of relatedId (the parent inverse).
        relations.push(rel.memberId === viewerId ? 'child' : 'parent');
        break;
      default:
        // grandparent, grandchild, or a foreign value: ignored (other).
        break;
    }
  }

  const priority: ViewerRelation[] = ['partner', 'parent', 'child', 'sibling'];
  for (const rel of priority) {
    if (relations.includes(rel)) return rel;
  }
  return 'other';
}
