import React from 'react';
import { useFamilyStore } from '../../store/familyStore';
import { useKinshipGraph } from '../../hooks/useKinshipGraph';
import { KinshipPanel } from './KinshipPanel';

/**
 * Bridge from the store to the kinship panel: the graph data is built by the
 * useKinshipGraph hook (members + relationships from the store), and the component
 * renders KinshipPanel for the selectedMember.
 *
 * The relation mapping convention now belongs to the hook (rel 'spouse' maps
 * symmetrically to a partner link, rel 'parent' maps directionally to ChildLink, see
 * src/hooks/useKinshipGraph.ts). The component only adds name lookup.
 * Pure UI: no server/prisma/API import, no side effects.
 */
export const KinshipPanelMount: React.FC = () => {
  const { graph, selectedMember } = useKinshipGraph();
  const members = useFamilyStore((s) => s.members);

  if (!selectedMember) {
    return null;
  }

  const getPersonName = (id: string): string =>
    members.find((m) => m.id === id)?.name ?? id;

  return (
    <KinshipPanel
      graph={graph}
      fromId={selectedMember.id}
      getPersonName={getPersonName}
    />
  );
};
