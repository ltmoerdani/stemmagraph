/**
 * Member redaction based on relationship visibility (phase i read-path wiring).
 * A PURE module: no imports other than the v260-i modules, no side effects.
 *
 * applyMemberVisibility calls resolveRelationshipVisibility from
 * relationship-privacy.ts (v260-i) WITHOUT changing it, then redacts the member
 * payload according to the result. redactMember only shapes the subset.
 *
 * v261-i contract: NO changes to relationship-privacy.ts, exportPrivacyGate.ts,
 * resn, schema, or lockfile.
 */

import {
  resolveRelationshipVisibility,
  type ViewerRelation,
} from './relationship-privacy';

/** Member input shape needed for redaction (subset of formatMember). */
export interface RedactableMember {
  id: string;
  treeId: string;
  name: string;
  isAlive: boolean;
  privacyStatus?: string | null;
  generation?: number | null;
  gender?: string | null;
}

/** Minimal name-only subset, the exact shape per the v261-i contract. */
export interface NameOnlyMember {
  id: string;
  treeId: string;
  name: string;
  isAlive: boolean;
  generation: number | null;
  gender: string | null;
}

export type RedactedMember = NameOnlyMember | null;

export function redactMember<T extends RedactableMember>(
  member: T,
  visibility: 'full' | 'name-only' | 'hidden',
): NameOnlyMember | T | null {
  if (visibility === 'hidden') return null;
  if (visibility === 'name-only') {
    return {
      id: member.id,
      treeId: member.treeId,
      name: member.name,
      isAlive: member.isAlive,
      generation: member.generation ?? null,
      gender: member.gender ?? null,
    };
  }
  return member;
}

/**
 * Combined visibility resolution (v260-i) and payload redaction.
 * privacyStatus and isAlive come from the member columns.
 */
export function applyMemberVisibility<T extends RedactableMember>(
  member: T,
  viewerRelation: ViewerRelation,
): T | NameOnlyMember | null {
  const visibility = resolveRelationshipVisibility({
    viewerRelation,
    privacyStatus: (member.privacyStatus as 'shared' | 'private' | null | undefined) ?? null,
    isAlive: member.isAlive,
  });
  return redactMember(member, visibility);
}
