/**
 * v458 phase 1: apply the (plain) layout plan to full React Flow nodes
 * on the main thread, and the async orchestrator for the component.
 *
 * This separation is the key to the worker architecture: the payload sent to the worker
 * only contains minimal fields (extractTierInput), the plan result is received and
 * applied to the full node objects here (apply). Callbacks in node.data
 * never cross into the worker, so it is free of DataCloneError.
 */
import { Position, type Edge } from '@xyflow/react';
import type { FamilyMemberFlowNode } from '../nodes/FamilyMemberNode';
import type { FamilyMember } from '../../../types/family';
import { layoutService } from './layoutService';
import type { TierPlanMemberInput, TierPlanResult } from './tierPlan';
import type { DagrePlanDirection, DagrePlanResult } from './dagrePlan';
import type { LayoutDirection } from './types';
import type { TierLayout } from './tierLayout';

/**
 * Minimal input per node for the tier plan. member is read defensively:
 * the old layout code also handled null/undefined members at runtime
 * (old tierLayout: member?.generation ?? 0).
 */
export const extractTierInput = (
  nodes: FamilyMemberFlowNode[]
): TierPlanMemberInput[] =>
  nodes.map((node) => {
    const member = node.data.member as FamilyMember | undefined;
    return {
      id: node.id,
      name: member?.name ?? '',
      generation: member?.generation ?? 0,
      parentIds: member?.parentIds,
      spouseId: member?.spouseId,
    };
  });

/**
 * Apply the tier plan to full nodes. The S-09 AC4 discipline is preserved:
 * the old data object is reused when the tier stamp is unchanged so the node
 * reference stays stable for unchanged parts (React.memo guard).
 */
export const applyTierPlan = (
  nodes: FamilyMemberFlowNode[],
  plan: TierPlanResult
): FamilyMemberFlowNode[] => {
  const tierIndexById = new Map<string, number>();
  plan.tiers.forEach((tier, index) => {
    tier.members.forEach((id) => {
      tierIndexById.set(id, index);
    });
  });

  return nodes.map((node) => {
    const position = plan.positions[node.id];
    if (!position) return node;
    const tierIndex = tierIndexById.get(node.id);
    const familyGroup = plan.familyGroups[node.id] ?? '';
    const dataUnchanged =
      node.data.tier === tierIndex &&
      node.data.generationY === position.y &&
      node.data.familyGroup === familyGroup;

    return {
      ...node,
      position: { x: position.x, y: position.y },
      data: dataUnchanged
        ? node.data
        : {
            ...node.data,
            tier: tierIndex,
            generationY: position.y,
            familyGroup,
          },
    };
  });
};

/** Apply the dagre plan (LR): positions plus left/right handle direction. */
export const applyDagrePlan = (
  nodes: FamilyMemberFlowNode[],
  plan: DagrePlanResult
): FamilyMemberFlowNode[] =>
  nodes.map((node) => {
    const position = plan.positions[node.id];
    if (!position) return node;
    return {
      ...node,
      targetPosition: Position.Left,
      sourcePosition: Position.Right,
      position: { x: position.x, y: position.y },
    };
  });

/** Async layout result, shape preserved from the LayoutEngine contract. */
export interface AsyncLayoutResult {
  nodes: FamilyMemberFlowNode[];
  /** Edges returned as-is, consistent with the old engine (all directions). */
  edges: Edge[];
  tiers: TierLayout[];
  meta: {
    engine: string;
    direction: LayoutDirection;
    nodeCount: number;
    edgeCount: number;
    tierCount: number;
    /** Wall-clock duration including the worker round-trip when used. */
    computeMs: number;
  };
}

const toEdgePairs = (edges: Edge[]): Array<{ source: string; target: string }> =>
  edges.map((edge) => ({ source: edge.source, target: edge.target }));

/**
 * Async layout orchestrator for the component: tier (TB) or dagre (LR)
 * via layoutService (worker + fallback), then apply on the main thread.
 */
export const computeLayoutAsync = async (
  nodes: FamilyMemberFlowNode[],
  edges: Edge[],
  options?: { direction?: LayoutDirection }
): Promise<AsyncLayoutResult> => {
  const direction: LayoutDirection = options?.direction ?? 'TB';
  const startedAt = Date.now();

  let layoutedNodes: FamilyMemberFlowNode[];
  let tiers: TierLayout[];
  if (direction === 'TB') {
    const plan = await layoutService.computeTierLayout(extractTierInput(nodes));
    layoutedNodes = applyTierPlan(nodes, plan);
    tiers = plan.tiers;
  } else {
    const dir: DagrePlanDirection = 'LR';
    const plan = await layoutService.computeDagreLayout(
      nodes.map((node) => node.id),
      toEdgePairs(edges),
      dir
    );
    layoutedNodes = applyDagrePlan(nodes, plan);
    tiers = [];
  }

  return {
    nodes: layoutedNodes,
    edges,
    tiers,
    meta: {
      engine: 'dagre-tier-async',
      direction,
      nodeCount: nodes.length,
      edgeCount: edges.length,
      tierCount: tiers.length,
      computeMs: Date.now() - startedAt,
    },
  };
};
