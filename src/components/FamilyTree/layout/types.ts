import type { Edge } from '@xyflow/react';
import type { FamilyMemberFlowNode } from '../nodes/FamilyMemberNode';
import type { TierLayout } from './tierLayout';

/** Layout direction, preserved from the old ReactFlowFamilyTree contract. */
export type LayoutDirection = 'TB' | 'LR';

/** Layout options accepted by the engine. */
export interface LayoutEngineOptions {
  direction?: LayoutDirection;
}

/** Layout result meta, for logging and the dev harness (S-09 U6). */
export interface LayoutEngineMeta {
  /** Name of the engine that ran the compute. */
  engine: string;
  direction: LayoutDirection;
  nodeCount: number;
  edgeCount: number;
  tierCount: number;
  /** Layout compute duration in milliseconds. */
  computeMs: number;
}

/**
 * Generation grid snap discipline: the TB layout snaps so cards stay
 * aligned on generation rows when moved manually.
 */
export interface LayoutSnapGrid {
  snapToGrid: boolean;
  snapGrid: [number, number];
}

/** Layout result: node positions + tiers + meta. */
export interface LayoutResult {
  nodes: FamilyMemberFlowNode[];
  edges: Edge[];
  tiers: TierLayout[];
  /** Result position per node id, so callers can read without scanning the array. */
  positions: Map<string, { x: number; y: number }>;
  snap: LayoutSnapGrid;
  meta: LayoutEngineMeta;
}

/**
 * Layout engine contract (S-09 AC1): input nodes + edges + options,
 * output node positions + tiers + meta. React components must not
 * import the layout library (dagre) directly; only through this interface.
 */
export interface LayoutEngine {
  readonly name: string;
  layout(
    nodes: FamilyMemberFlowNode[],
    edges: Edge[],
    options?: LayoutEngineOptions
  ): LayoutResult;
}
