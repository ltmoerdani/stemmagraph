import { useMemo } from 'react';
import { useFamilyStore } from '../store/familyStore';
import {
  buildKinshipGraph,
  type ChildLink,
  type KinshipGraph,
} from '../lib/genealogy/kinship';
import { makePartnerRelation } from '../lib/genealogy/relationship';
import type { FamilyMember } from '../types/family';

/**
 * Kinship store bridge hook: builds a pure KinshipGraph from members +
 * relationships and forwards selectedMember from the store.
 *
 * Mapping logic follows the KinshipPanelMount selector pattern (v141):
 * symmetric 'spouse' rels map to partner links, directed 'parent' rels
 * (memberId parent, relatedId child) map to ChildLink. This hook is a data
 * provider only; consumption in the mount follows in the next refactor phase
 * so mount behavior is not duplicated.
 *
 * Pure data: no server/prisma/API imports, no side effects.
 */
interface KinshipGraphState {
  graph: KinshipGraph;
  selectedMember: FamilyMember | null;
}

export function useKinshipGraph(): KinshipGraphState {
  const members = useFamilyStore((s) => s.members);
  const relationships = useFamilyStore((s) => s.relationships);
  const selectedMember = useFamilyStore((s) => s.selectedMember);

  return useMemo(
    () => {
      const persons = members.map((m) => m.id);
      const partnerLinks = relationships
        .filter((r) => r.type === 'spouse')
        .map((r) => makePartnerRelation(r.memberId, r.relatedId));
      const childLinks: ChildLink[] = relationships
        .filter((r) => r.type === 'parent')
        .map((r): ChildLink => ({
          childId: r.relatedId,
          parentId: r.memberId,
          type: 'BIRTH',
        }));
      const graph = buildKinshipGraph(persons, partnerLinks, childLinks);
      return { graph, selectedMember };
    },
    [members, relationships, selectedMember],
  );
}
