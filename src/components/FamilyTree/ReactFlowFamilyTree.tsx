import React, { memo, useCallback, useEffect, useState, useMemo, useRef } from 'react';
import {
  ReactFlow,
  Edge,
  useNodesState,
  useEdgesState,
  Controls,
  MiniMap,
  Background,
  Connection,
  NodeTypes,
  EdgeTypes,
  ReactFlowProvider,
  useReactFlow,
  Panel,
  BackgroundVariant,
  NodeChange,
  type AriaLabelConfig,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useTranslation } from 'react-i18next';
import type { FamilyMember } from '../../types/family';
import { useFamilyStore } from '../../store/familyStore';
import { FamilyMemberNode, type FamilyMemberFlowNode } from './nodes/FamilyMemberNode';
import { MarriageEdge } from './edges/MarriageEdge';
import { ParentChildEdge } from './edges/ParentChildEdge';
import { SiblingEdge } from './edges/SiblingEdge';
import { ExportControls } from './controls/ExportControls';
import { ImportControls } from './controls/ImportControls';
import { FamilyTreeControls } from './controls/FamilyTreeControls';
import { MemberEditModal } from './modals/MemberEditModal';
import { constrainNodeMovement } from './layout/tierLayout';
import { computeLayoutAsync, getSnapGrid, type TierLayout } from './layout';
import {
  DEFAULT_GENERATION_LIMIT_STATE,
  applyGenerationLimit,
  collapseToDefaultLimit,
  countGenerationSpan,
  expandAllGenerations,
  expandBranch,
  groupMembersByGeneration,
  hydrateStableByKey,
  type GenerationLimitState,
  type HydrationSpec,
  type StableHydrationEntry,
} from './generations';
import { shouldOnlyRenderVisibleElements } from './generations';
import { parentChildMarkerEnd } from './edges/edgeMarkers';
// BUG 1: the handle -> relationship intent translation lives in a pure module
// so it can be tested without React and this component file only exports
// components.
import { hasExistingRelation, resolveConnectIntent } from './connectIntent';

// Define custom node and edge types
const nodeTypes: NodeTypes = {
  familyMember: FamilyMemberNode,
};

const edgeTypes: EdgeTypes = {
  marriage: MarriageEdge,
  parentChild: ParentChildEdge,
  sibling: SiblingEdge,
};

// Layout is injected through an interface (S-09 AC1): the component never
// imports dagre directly. v458 phase 1: compute runs through
// computeLayoutAsync (Web Worker with automatic main-thread fallback, see
// layout/).

interface ReactFlowFamilyTreeProps {
  members: FamilyMember[];
  onMemberUpdate?: (member: FamilyMember) => void;
  onMemberAdd?: (member: Partial<FamilyMember>) => void;
  onMemberDelete?: (memberId: string) => void;
  /** S-14 U3: id of a member that must be brought into view (expand + fitView). */
  revealMemberId?: string | null;
  /** S-14 U3: called after the viewport has been centered on the reveal member. */
  onMemberRevealed?: () => void;
}

/**
 * Node interaction handlers; the component injects stable versions (S-09 AC4+AC5).
 */
export interface MemberNodeHandlers {
  onEdit: (member: FamilyMember) => void;
  onDelete?: (memberId: string) => void;
  onAddChild: (parentId: string) => void;
  onAddSpouse: (memberId: string) => void;
}

/**
 * Converts one family member to a React Flow node.
 * Position {0,0}: filled in by the layout engine.
 */
const createMemberNode = (
  member: FamilyMember,
  handlers: MemberNodeHandlers
): FamilyMemberFlowNode => ({
  id: member.id,
  type: 'familyMember',
  position: { x: 0, y: 0 }, // Will be set by layout algorithm
  data: {
    member,
    onEdit: handlers.onEdit,
    onDelete: handlers.onDelete,
    onAddChild: handlers.onAddChild,
    onAddSpouse: handlers.onAddSpouse,
  },
  draggable: true,
});

/**
 * Creates edge hydration specs between family members (S-09 AC4).
 * sources = the member objects that back the edge; as long as their references
 * do not change, the previous edge instance is reused (not rebuilt).
 */
const createFamilyEdgeSpecs = (
  members: FamilyMember[]
): HydrationSpec<FamilyMember, Edge>[] => {
  const specs: HydrationSpec<FamilyMember, Edge>[] = [];
  const byId = new Map(members.map((member) => [member.id, member]));
  const siblingsMap = new Map<string, FamilyMember[]>();
  // QA put-1 Finding-3: dedup marriage edges per couple. The key is the
  // lexicographically sorted pair id, replacing the member.id < spouse.id
  // comparison that failed when a new id was lexicographically larger.
  const marriageSeen = new Set<string>();

  members.forEach((member) => {
    // Create spouse connections (direct horizontal lines), one edge per couple
    const spouseList = member.spouseIds ?? (member.spouseId ? [member.spouseId] : []);
    spouseList.forEach((rawSpouseId) => {
      const spouse = byId.get(rawSpouseId);
      if (!spouse) return;
      const [left, right] = member.id < spouse.id ? [member, spouse] : [spouse, member];
      const pairKey = `${left.id}|${right.id}`;
      if (marriageSeen.has(pairKey)) return;
      marriageSeen.add(pairKey);
      specs.push({
        key: `spouse-${left.id}-${right.id}`,
        sources: [left, right],
        build: () => ({
          id: `spouse-${left.id}-${right.id}`,
          source: left.id,
          target: right.id,
          type: 'marriage', // Uses simplified MarriageEdge
          data: { relationship: 'spouse' },
        }),
      });
    });

    // Create parent-child edges (bracket style)
    if (member.parentIds && member.parentIds.length > 0) {
      member.parentIds.forEach((parentId) => {
        const parent = byId.get(parentId);
        specs.push({
          key: `parent-${parentId}-${member.id}`,
          sources: [member, parent ?? member],
          build: () => ({
            id: `parent-${parentId}-${member.id}`,
            source: parentId,
            target: member.id,
            type: 'parentChild',
            data: { relationship: 'parentChild' },
            // Relationship direction semantics (v385): top-down convention, the
            // arrow points at the child. The GEDCOM 7 hub model (FAMC/FAMS)
            // does not define a visual direction; the Gramps precedent makes the
            // arrow direction a user option.
            // The marker comes from the pure helper parentChildMarkerEnd(): null
            // color so it follows the --xy-edge-stroke theme; couples and
            // siblings get no arrow.
            // markerUnits defaults to strokeWidth; switch to userSpaceOnUse if
            // stroke-width ends up differing per relation or changes on select.
            markerEnd: parentChildMarkerEnd(),
          }),
        });
      });

      // Group siblings for bracket connections
      const sortedParentIds = [...member.parentIds].sort((a, b) => a.localeCompare(b));
      const parentKey = sortedParentIds.join('-');
      if (!siblingsMap.has(parentKey)) {
        siblingsMap.set(parentKey, []);
      }
      siblingsMap.get(parentKey)?.push(member);
    }
  });

  // Create sibling connections in bracket style
  siblingsMap.forEach((siblings) => {
    if (siblings.length > 1) {
      for (let i = 0; i < siblings.length - 1; i++) {
        const left = siblings[i];
        const right = siblings[i + 1];
        specs.push({
          key: `sibling-${left.id}-${right.id}`,
          sources: [left, right],
          build: () => ({
            id: `sibling-${left.id}-${right.id}`,
            source: left.id,
            target: right.id,
            type: 'sibling',
            data: { relationship: 'sibling' },
          }),
        });
      }
    }
  });

  return specs;
};

type GridPatternType = 'dots' | 'lines' | 'cross';

/**
 * Pure grid helper (S-09 AC5): hoisted out of the component so the function
 * identity stays stable across renders.
 */
const convertToBackgroundVariant = (pattern: GridPatternType): BackgroundVariant => {
  return pattern as BackgroundVariant;
};

const getGridBackgroundColor = (variant: BackgroundVariant): string => {
  switch (variant) {
    case 'dots':
      return '#d1d5db';
    case 'cross':
      return '#e5e7eb';
    default:
      return '#e5e7eb';
  }
};

const getGridGap = (variant: BackgroundVariant): number => {
  return variant === 'lines' ? 25 : 30;
};

const getGridSize = (variant: BackgroundVariant): number => {
  switch (variant) {
    case 'dots':
      return 1;
    case 'cross':
      return 0.5;
    default:
      return 0.5;
  }
};

const ReactFlowFamilyTreeInner: React.FC<ReactFlowFamilyTreeProps> = ({
  members,
  onMemberUpdate,
  onMemberAdd,
  onMemberDelete,
  revealMemberId,
  onMemberRevealed,
}) => {
  const { fitView, getNodes, getEdges } = useReactFlow<FamilyMemberFlowNode, Edge>();
  const [nodes, setNodes, onNodesChange] = useNodesState<FamilyMemberFlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [editingMember, setEditingMember] = useState<FamilyMember | null>(null);
  const [layoutDirection, setLayoutDirection] = useState<'TB' | 'LR'>('TB');
  const [tiers, setTiers] = useState<TierLayout[]>([]);
  const [gridType, setGridType] = useState<GridPatternType>('lines');
  const [showGrid, setShowGrid] = useState(true);
  const [generationLimitState, setGenerationLimitState] = useState<GenerationLimitState>(
    DEFAULT_GENERATION_LIMIT_STATE
  );
  const { t } = useTranslation('canvas');

  // S-08: canvas a11y label configuration. Keys follow the AriaLabelConfig type
  // from @xyflow/system (11 keys); ariaLiveMessage is a function called by
  // React Flow when a node is moved with the keyboard.
  const ariaLabelConfig = useMemo<AriaLabelConfig>(
    () => ({
      'node.a11yDescription.default': t('a11y.node.default'),
      'node.a11yDescription.keyboardDisabled': t('a11y.node.keyboardDisabled'),
      'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }) =>
        t('a11y.node.ariaLiveMessage', { direction, x, y }),
      'edge.a11yDescription.default': t('a11y.edge.default'),
      'controls.ariaLabel': t('a11y.controls.ariaLabel'),
      'controls.zoomIn.ariaLabel': t('a11y.controls.zoomIn'),
      'controls.zoomOut.ariaLabel': t('a11y.controls.zoomOut'),
      'controls.fitView.ariaLabel': t('a11y.controls.fitView'),
      'controls.interactive.ariaLabel': t('a11y.controls.interactive'),
      'minimap.ariaLabel': t('a11y.minimap'),
      'handle.ariaLabel': t('a11y.handle'),
    }),
    [t]
  );

  // S-09 AC2: generation limit (pure function, default-on)
  const generationLimit = useMemo(
    () => applyGenerationLimit(members, generationLimitState),
    [members, generationLimitState]
  );
  const visibleMembers = generationLimit.visibleMembers;
  // S-09 AC7: total generation span for the limit label (measured in
  // generations, not the number of individuals).
  const totalGenerations = useMemo(
    () => countGenerationSpan(members),
    [members]
  );

  // S-09 AC2: branch controls; full expansion goes through an i18n confirm.
  const handleExpandBranch = useCallback((memberId: string) => {
    setGenerationLimitState((state) => expandBranch(state, memberId));
  }, []);
  const handleCollapseGenerations = useCallback(() => {
    setGenerationLimitState((state) => collapseToDefaultLimit(state));
  }, []);
  const handleExpandAllGenerations = useCallback(() => {
    if (window.confirm(t('generations.expandAllWarning', { count: members.length }))) {
      setGenerationLimitState((state) => expandAllGenerations(state));
    }
  }, [t, members.length]);

  // S-09 AC5: hoisted interaction handlers + ref delegation. Nodes reused by the
  // hydration cache call handlers through actionsRef, so no stale closure
  // survives when the onMemberAdd/onMemberDelete props change.
  const membersRef = useRef(new Map<string, FamilyMember>());
  membersRef.current = new Map(members.map((member) => [member.id, member]));

  const actionsRef = useRef<MemberNodeHandlers>({
    onEdit: setEditingMember,
    onDelete: onMemberDelete,
    onAddChild: () => undefined,
    onAddSpouse: () => undefined,
  });
  actionsRef.current = {
    onEdit: setEditingMember,
    onDelete: onMemberDelete,
    onAddChild: (parentId: string) => {
      if (onMemberAdd) {
        const parentMember = membersRef.current.get(parentId);
        onMemberAdd({
          parentIds: [parentId],
          generation: (parentMember?.generation ?? 0) + 1,
        });
      }
    },
    onAddSpouse: (memberId: string) => {
      if (onMemberAdd) {
        const selfMember = membersRef.current.get(memberId);
        onMemberAdd({
          spouseId: memberId,
          generation: selfMember?.generation ?? 0,
        });
      }
    },
  };

  // Stable node factory: depends only on the useCallback expand handler.
  const buildMemberNode = useCallback(
    (member: FamilyMember, hiddenDescendantCount: number | undefined) => {
      const base = createMemberNode(member, {
        onEdit: (m) => actionsRef.current.onEdit(m),
        onDelete: (id) => actionsRef.current.onDelete?.(id),
        onAddChild: (id) => actionsRef.current.onAddChild(id),
        onAddSpouse: (id) => actionsRef.current.onAddSpouse(id),
      });
      return {
        ...base,
        data: {
          ...base.data,
          onExpandBranch: handleExpandBranch,
          hiddenDescendantCount,
        },
      };
    },
    [handleExpandBranch]
  );

  // S-09 AC4: memoized nodes/edges construction per generation scope with a
  // reference cache; expanding one branch only builds new nodes for that
  // branch, older nodes are reused with identical references.
  const nodesCacheRef = useRef<Map<string, StableHydrationEntry<FamilyMember | number, FamilyMemberFlowNode>>>(
    new Map()
  );
  const edgesCacheRef = useRef<Map<string, StableHydrationEntry<FamilyMember, Edge>>>(
    new Map()
  );

  const { initialNodes, initialEdges } = useMemo(() => {
    const nodeSpecs: HydrationSpec<FamilyMember | number, FamilyMemberFlowNode>[] = [];
    const byGeneration = groupMembersByGeneration(visibleMembers);
    for (const generationMembers of byGeneration.values()) {
      for (const member of generationMembers) {
        const hiddenCount = generationLimit.hiddenDescendantCounts.get(member.id);
        nodeSpecs.push({
          key: member.id,
          sources: [member, hiddenCount ?? 0],
          build: () => buildMemberNode(member, hiddenCount),
        });
      }
    }
    const hydratedNodes = hydrateStableByKey(nodesCacheRef.current, nodeSpecs);
    nodesCacheRef.current = hydratedNodes.cache;

    const edgeSpecs = createFamilyEdgeSpecs(visibleMembers);
    const hydratedEdges = hydrateStableByKey(edgesCacheRef.current, edgeSpecs);
    edgesCacheRef.current = hydratedEdges.cache;

    return {
      initialNodes: hydratedNodes.values,
      initialEdges: hydratedEdges.values,
    };
  }, [visibleMembers, generationLimit, buildMemberNode]);

  // Apply layout when members change.
  // v458 phase 1: async layout through computeLayoutAsync (Web Worker with
  // automatic main-thread fallback). The cancelled guard prevents setNodes
  // after unmount or once the next effect has already started.
  useEffect(() => {
    let cancelled = false;
    // Every layout algorithm (tier TB / dagre LR) lives in the engine.
    computeLayoutAsync(initialNodes, initialEdges, {
      direction: layoutDirection,
    }).then((result) => {
      if (cancelled) return;
      setNodes(result.nodes);
      setEdges(layoutDirection === 'TB' ? initialEdges : result.edges);
      setTiers(result.tiers);
      setTimeout(() => {
        fitView({ padding: 0.2 });
      }, 100);
    });
    return () => {
      cancelled = true;
    };
  }, [initialNodes, initialEdges, layoutDirection, setNodes, setEdges, fitView]);

  // S-14 U3: a new member must be visible after saving. When the id sits
  // outside the generation window, expand its ancestor branch; once the node
  // exists on the canvas, center the viewport on it (220ms delay to beat the
  // generic post-layout fitView).
  // v446 P-01: the effect no longer depends on the full nodes array
  // (useNodesState replaces the reference on every drag frame). Nodes are read
  // through getNodes() inside the timer callback, so the effect only runs when
  // revealMemberId or the generation window changes.
  useEffect(() => {
    if (!revealMemberId) return;
    if (!membersRef.current.has(revealMemberId)) return;
    if (!visibleMembers.some((m) => m.id === revealMemberId)) {
      const member = membersRef.current.get(revealMemberId);
      const parentId =
        member?.parentIds && member.parentIds.length > 0 ? member.parentIds[0] : undefined;
      setGenerationLimitState((state) =>
        parentId ? expandBranch(state, parentId) : expandAllGenerations(state)
      );
      return;
    }
    const targetId = revealMemberId;
    const timer = setTimeout(() => {
      const node = getNodes().find((n) => n.id === targetId);
      if (node) {
        fitView({ nodes: [{ id: targetId }], padding: 0.35, duration: 400, maxZoom: 1.25 });
        onMemberRevealed?.();
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [revealMemberId, visibleMembers, getNodes, fitView, onMemberRevealed]);

  // Custom node change handler to constrain movement
  const handleNodesChange = useCallback((changes: NodeChange<FamilyMemberFlowNode>[]) => {
    if (layoutDirection === 'TB' && tiers.length > 0) {
      const constrainedChanges = changes.map(change => {
        if (change.type === 'position' && 'position' in change && change.position) {
          const constrainedPosition = constrainNodeMovement(
            change.id,
            change.position,
            tiers
          );
          return {
            ...change,
            position: constrainedPosition
          };
        }
        return change;
      });
      onNodesChange(constrainedChanges);
    } else {
      onNodesChange(changes);
    }
  }, [onNodesChange, layoutDirection, tiers]);

  // BUG 1 fix: lines drawn by the user are written to the adapter through the
  // store, not only into local React Flow state. There is no local addEdge at
  // all so no ghost edge can diverge from the server data.
  const addRelationship = useFamilyStore((s) => s.addRelationship);
  const fetchMembers = useFamilyStore((s) => s.fetchMembers);
  const activeTreeId = useFamilyStore((s) => s.currentFamilyTreeId);
  const [connectError, setConnectError] = useState<string | null>(null);

  // A duplicate is enough to refresh: a refetch rebuilds the canonical edges
  // from server relationships without writing twin relations to the adapter.
  const refreshMembersAfterConnect = useCallback(() => {
    if (activeTreeId && fetchMembers) void fetchMembers(activeTreeId);
    fitView({ padding: 0.2 });
  }, [activeTreeId, fetchMembers, fitView]);

  const onConnect = useCallback(
    (params: Connection) => {
      const intent = resolveConnectIntent(params);
      if (!intent) return;

      if (hasExistingRelation(membersRef.current, intent)) {
        refreshMembersAfterConnect();
        return;
      }

      // Store not wired yet (e.g. isolated render/unit test): do not write a
      // local edge that the layout would discard later.
      if (!addRelationship) return;

      void addRelationship(intent.memberId, intent.relatedId, intent.type)
        .then(() => {
          setConnectError(null);
        })
        .catch((error: unknown) => {
          // Non-blocking message; the canvas never keeps a ghost edge, so
          // refreshing the viewport keeps the user's focus in place.
          setConnectError(
            error instanceof Error && error.message
              ? error.message
              : t('connect.saveFailed', {
                  defaultValue: 'Failed to save the relationship. Try again.',
                })
          );
          fitView({ padding: 0.2 });
        });
    },
    [addRelationship, refreshMembersAfterConnect, fitView, t]
  );

  const handleLayoutChange = useCallback((direction: 'TB' | 'LR') => {
    setLayoutDirection(direction);
  }, []);

  const handleAutoLayout = useCallback(() => {
    // v458 phase 1: async layout through computeLayoutAsync (worker + fallback).
    void computeLayoutAsync(getNodes(), getEdges(), {
      direction: layoutDirection,
    }).then((result) => {
      setNodes(result.nodes);
      setEdges(layoutDirection === 'TB' ? getEdges() : result.edges);
      setTiers(result.tiers);
      setTimeout(() => {
        fitView({ padding: 0.2 });
      }, 100);
    });
  }, [getNodes, getEdges, layoutDirection, setNodes, setEdges, fitView]);

  const handleFitView = useCallback(() => {
    fitView({ padding: 0.2, duration: 800 });
  }, [fitView]);


  return (
    <div className="w-full h-full relative">
      {/* BUG 1: a failed line save is shown inline, it never blocks the canvas
          and the user can dismiss it. */}
      {connectError && (
        <div
          role="alert"
          className="absolute left-1/2 top-2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 shadow-sm"
        >
          <span>{connectError}</span>
          <button
            type="button"
            className="rounded border border-red-300 bg-white px-2 py-0.5 text-xs text-red-700 hover:bg-red-100"
            onClick={() => setConnectError(null)}
          >
            {t('connect.dismiss', { defaultValue: 'Dismiss' })}
          </button>
        </div>
      )}
      <ReactFlow<FamilyMemberFlowNode>
        nodes={nodes}
        edges={edges}
        onNodesChange={handleNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        attributionPosition={undefined} // Remove React Flow attribution
        className="bg-gray-50"
        minZoom={0.1}
        maxZoom={2}
        defaultViewport={{ x: 0, y: 0, zoom: 0.8 }}
        snapToGrid={getSnapGrid(layoutDirection).snapToGrid}
        snapGrid={getSnapGrid(layoutDirection).snapGrid}
        onlyRenderVisibleElements={shouldOnlyRenderVisibleElements(nodes.length)}
        nodesFocusable
        edgesFocusable
        ariaLabelConfig={ariaLabelConfig}
        proOptions={{
          hideAttribution: true // Hide React Flow attribution if using Pro
        }}
      >
        {/* Enhanced Background with softer grid pattern */}
        {showGrid && (
          <Background 
            variant={convertToBackgroundVariant(gridType)}
            gap={getGridGap(convertToBackgroundVariant(gridType))}
            size={getGridSize(convertToBackgroundVariant(gridType))}
            color={getGridBackgroundColor(convertToBackgroundVariant(gridType))}
            style={{
              backgroundColor: '#fafafa',
              opacity: 0.4,
            }}
          />
        )}
        
        {/* Major grid lines - much softer with adjusted spacing */}
        {showGrid && gridType === 'lines' && (
          <Background 
            variant={convertToBackgroundVariant('lines')}
            gap={125}
            size={1}
            color="#d1d5db"
            offset={0}
            style={{
              opacity: 0.15,
            }}
          />
        )}

        {/* Controls for zoom, fit view, etc. */}
        <Controls 
          position="bottom-right"
          showInteractive={false}
          className="bg-white border border-gray-300 rounded-lg shadow-lg"
        />

        {/* Minimap for navigation */}
        <MiniMap
          position="bottom-left"
          className="bg-white border border-gray-300 rounded-lg shadow-lg"
          nodeColor={(node) => {
            const member = node.data?.member as FamilyMember;
            if (!member) return '#e5e7eb';
            return member.gender === 'male' ? '#3b82f6' : '#ec4899';
          }}
          maskColor="rgba(0, 0, 0, 0.1)"
          pannable
          zoomable
        />

        {/* Custom control panels */}
        <Panel position="top-left" className="space-y-2">
          <FamilyTreeControls
            onLayoutChange={handleLayoutChange}
            onAutoLayout={handleAutoLayout}
            onFitView={handleFitView}
            currentLayout={layoutDirection}
            gridType={convertToBackgroundVariant(gridType)}
            showGrid={showGrid}
            onGridTypeChange={(type: BackgroundVariant) => {
              setGridType(type as GridPatternType);
            }}
            onGridToggle={setShowGrid}
          />
        </Panel>

        <Panel position="top-right">
          <ExportControls />
          <div className="mt-2">
            <ImportControls />
          </div>
        </Panel>

        {/* Tier indicators for vertical layout */}
        {layoutDirection === 'TB' && tiers.length > 0 && (
          <Panel position="top-center" className="pointer-events-none">
            <div className="text-xs text-gray-500 bg-white/80 px-2 py-1 rounded">
              {t('generations.tierIndicator', { count: tiers.length })}
            </div>
          </Panel>
        )}

        {/* S-09 AC2: generation limit controls */}
        {(generationLimitState.fullExpand ||
          generationLimitState.expandedBranches.size > 0 ||
          generationLimit.hiddenDescendantCounts.size > 0) && (
          <Panel position="top-center" className="mt-10">
            <div className="flex items-center gap-2 text-xs bg-white/90 border border-gray-200 px-2 py-1 rounded">
              <span className="text-gray-600">
                {generationLimitState.fullExpand
                  ? t('generations.expandAll')
                  : t('generations.limitNotice', {
                      shown: generationLimitState.maxGenerations,
                      total: totalGenerations,
                    })}
              </span>
              {!generationLimitState.fullExpand && (
                <button
                  type="button"
                  className="px-2 py-0.5 border border-gray-300 rounded text-gray-700 bg-white hover:bg-gray-100"
                  onClick={handleExpandAllGenerations}
                >
                  {t('generations.expandAll')}
                </button>
              )}
              {(generationLimitState.fullExpand ||
                generationLimitState.expandedBranches.size > 0) && (
                <button
                  type="button"
                  className="px-2 py-0.5 border border-gray-300 rounded text-gray-700 bg-white hover:bg-gray-100"
                  onClick={handleCollapseGenerations}
                >
                  {t('generations.collapse')}
                </button>
              )}
            </div>
          </Panel>
        )}
      </ReactFlow>

      {/* Edit Member Modal */}
      {editingMember && (
        <MemberEditModal
          member={editingMember}
          isOpen={!!editingMember}
          onClose={() => setEditingMember(null)}
          onSave={(updatedMember) => {
            if (onMemberUpdate) {
              onMemberUpdate(updatedMember);
            }
            setEditingMember(null);
          }}
        />
      )}
    </div>
  );
};

const ReactFlowFamilyTreeImpl: React.FC<ReactFlowFamilyTreeProps> = (props) => {
  return (
    <ReactFlowProvider>
      <ReactFlowFamilyTreeInner {...props} />
    </ReactFlowProvider>
  );
};

const ReactFlowFamilyTreeMemo = memo(ReactFlowFamilyTreeImpl);
export const ReactFlowFamilyTree = ReactFlowFamilyTreeMemo;