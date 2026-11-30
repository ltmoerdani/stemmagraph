/**
 * v458 phase 1: pure core of the dagre position computation (LR direction).
 *
 * This module only imports dagre and plain data, without React Flow types,
 * so it can run identically on the main thread and in a Web Worker.
 * The spacing constants are preserved from the old getLayoutedElements in
 * dagreTierEngine.ts so the layout result is identical (non-regression refactor).
 *
 * Implementation difference from the old code: the graph is created fresh per
 * call (not a reused global module) so it is stateless and safe
 * against worker messages arriving in sequence. Dagre is deterministic
 * for the same graph and configuration, the position results do not change.
 */
import dagre from 'dagre';

export interface DagrePlanNodeInput {
  id: string;
}

export interface DagrePlanEdgeInput {
  source: string;
  target: string;
}

export interface DagrePlanPosition {
  x: number;
  y: number;
}

export interface DagrePlanResult {
  positions: Record<string, DagrePlanPosition>;
}

// Constants moved as-is from the old dagreTierEngine.ts.
const NODE_WIDTH = 200;
const NODE_HEIGHT = 140;

export type DagrePlanDirection = 'LR';

/**
 * Pure dagre core: centered positions per node id from the minimal input.
 * Used by the LR path; the TB path uses tierPlan.ts.
 */
export const computeDagrePlan = (
  nodes: DagrePlanNodeInput[],
  edges: DagrePlanEdgeInput[],
  direction: DagrePlanDirection = 'LR'
): DagrePlanResult => {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({
    rankdir: direction,
    nodesep: 150,
    ranksep: 280,
    marginx: 80,
    marginy: 80,
  });

  nodes.forEach((node) => {
    graph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  });
  edges.forEach((edge) => {
    graph.setEdge(edge.source, edge.target);
  });

  dagre.layout(graph);

  const positions: Record<string, DagrePlanPosition> = {};
  nodes.forEach((node) => {
    const placed = graph.node(node.id);
    positions[node.id] = {
      x: placed.x - NODE_WIDTH / 2,
      y: placed.y - NODE_HEIGHT / 2,
    };
  });

  return { positions };
};
