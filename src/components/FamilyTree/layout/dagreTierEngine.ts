/**
 * DagreTierEngine (S-09 AC1, v458 phase 1 refactor).
 *
 * The original content of this file is the MOVE of layout logic from
 * ReactFlowFamilyTree.tsx. v458 phase 1 moved the computation core to
 * pure modules (tierPlan.ts and dagrePlan.ts) shared with the
 * Web Worker path (layoutService.ts). The constants, spacing numbers, and step order
 * are preserved as-is so the render result is identical to
 * before the refactor.
 *
 * This engine stays synchronous (LayoutEngine contract, used by tests and
 * non-component callers); the component uses the async computeLayoutAsync path
 * (layoutApply.ts) which runs the same compute via the worker.
 */
import { Position, type Edge } from '@xyflow/react';
import type { FamilyMemberFlowNode } from '../nodes/FamilyMemberNode';
import { computeDagrePlan } from './dagrePlan';
import { calculateTierLayout, type TierLayout } from './tierLayout';
import type {
  LayoutDirection,
  LayoutEngine,
  LayoutEngineOptions,
  LayoutResult,
  LayoutSnapGrid,
} from './types';

/**
 * Generation grid snap: TB snaps to a grid so cards align on generation rows,
 * LR is free. Preserved from the old contract.
 */
export const getSnapGrid = (direction: LayoutDirection): LayoutSnapGrid =>
  direction === 'TB'
    ? { snapToGrid: true, snapGrid: [25, 50] }
    : { snapToGrid: false, snapGrid: [25, 50] };

/**
 * Pure dagre layout (LR): centered positions and left/right handle direction.
 * Moved as-is from the old getLayoutedElements; the compute core lives
 * in dagrePlan.ts (pure worker-safe module).
 */
const getLayoutedElements = (
  nodes: FamilyMemberFlowNode[],
  edges: Edge[]
): { nodes: FamilyMemberFlowNode[]; edges: Edge[] } => {
  const plan = computeDagrePlan(
    nodes.map((node) => ({ id: node.id })),
    edges.map((edge) => ({ source: edge.source, target: edge.target })),
    'LR'
  );

  const layoutedNodes = nodes.map((node) => {
    const placed = plan.positions[node.id];
    return {
      ...node,
      targetPosition: Position.Left,
      sourcePosition: Position.Right,
      position: placed ? { x: placed.x, y: placed.y } : node.position,
    };
  });

  return { nodes: layoutedNodes, edges };
};

const nowMs = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

/**
 * Combined engine: TB uses the generation tier layout, LR uses dagre.
 */
export class DagreTierEngine implements LayoutEngine {
  readonly name = 'dagre-tier';

  layout(
    nodes: FamilyMemberFlowNode[],
    edges: Edge[],
    options?: LayoutEngineOptions
  ): LayoutResult {
    const direction: LayoutDirection = options?.direction ?? 'TB';
    const startedAt = nowMs();

    let layoutedNodes: FamilyMemberFlowNode[];
    let layoutedEdges: Edge[];
    let tiers: TierLayout[];
    if (direction === 'TB') {
      const tiered = calculateTierLayout(nodes);
      layoutedNodes = tiered.layoutedNodes;
      layoutedEdges = edges;
      tiers = tiered.tiers;
    } else {
      const dagred = getLayoutedElements(nodes, edges);
      layoutedNodes = dagred.nodes;
      layoutedEdges = dagred.edges;
      tiers = [];
    }

    const positions = new Map(
      layoutedNodes.map((node) => [
        node.id,
        { x: node.position.x, y: node.position.y },
      ])
    );

    return {
      nodes: layoutedNodes,
      edges: layoutedEdges,
      tiers,
      positions,
      snap: getSnapGrid(direction),
      meta: {
        engine: this.name,
        direction,
        nodeCount: nodes.length,
        edgeCount: edges.length,
        tierCount: tiers.length,
        computeMs: nowMs() - startedAt,
      },
    };
  }
}

/** Single instance, used by the component via the LayoutEngine interface. */
export const dagreTierEngine: LayoutEngine = new DagreTierEngine();
