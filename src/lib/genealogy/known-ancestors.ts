/**
 * Pure known-ancestors distribution module for GOAL v296.
 *
 * No imports except types from family-graph (which is also
 * pure). Metric: computeKnownAncestorsDistribution computes the
 * per-generation known-ancestor distribution from one root. Each
 * generation g has 2^g total slots and known is the unique
 * ancestors reached at that generation. Tree health tab anchor
 * MagicSunday/webtrees-statistics (research 079, verified 18 Oct).
 *
 * BFS traversal from rootId through ParentEdge (child to parent)
 * with a GLOBAL first-touch visited set, pattern v292/v294: the same
 * ancestor reached through several paths (pedigree collapse) is counted
 * ONCE at the shortest BFS distance generation. Unknown parents outside
 * personIds still consume a slot (total 2^g) but are not expanded,
 * so the slot is still counted even when the person does not exist
 * (still counted as known because reached via an edge, with no
 * downstream edge to expand). A generation whose frontier is empty
 * is not included in the output and traversal stops; once one generation
 * is empty, every later generation is also empty under BFS first-touch.
 *
 * Fraction = known divided by total slots, 4 decimals [inference,
 * inherited from the Sena draft]. rootId must be registered in
 * personIds, a VALIDATION error when absent. maxGenerations default 8,
 * range 1 to 20, outside the range a VALIDATION error (inherited from v293).
 */

import type { FamilyGraph } from './family-graph';

export interface KnownAncestorGeneration {
  /** Generation number, starting at 1 (the root's parents). */
  generation: number;
  /** Unique ancestors reached at this generation (global visited set). */
  known: number;
  /** Total slots for this generation, 2^generation. */
  total: number;
  /** known divided by total, 4 decimals. */
  fraction: number;
}

export interface KnownAncestorsDistribution {
  rootId: string;
  maxGenerations: number;
  generations: KnownAncestorGeneration[];
  totalKnown: number;
}

const DEFAULT_MAX_GENERATIONS = 8;
const MIN_MAX_GENERATIONS = 1;
const MAX_MAX_GENERATIONS = 20;

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Per-generation known-ancestor distribution from rootId. Deterministic
 * result: BFS uses a FIFO queue and children are processed in the order
 * of ParentEdge in the graph, so two calls on the same graph produce
 * exactly the same structure.
 */
export function computeKnownAncestorsDistribution(
  graph: FamilyGraph,
  rootId: string,
  maxGenerations: number = DEFAULT_MAX_GENERATIONS,
): KnownAncestorsDistribution {
  if (!Number.isInteger(maxGenerations) || maxGenerations < MIN_MAX_GENERATIONS || maxGenerations > MAX_MAX_GENERATIONS) {
    throw new Error(
      `maxGenerations VALIDATION: must be an integer between ${MIN_MAX_GENERATIONS} and ${MAX_MAX_GENERATIONS}, got ${maxGenerations}`,
    );
  }
  if (!graph.personIds.includes(rootId)) {
    throw new Error(`rootId VALIDATION: ${rootId} is not in personIds`);
  }

  // Child-to-parent map, ordered by ParentEdge in the graph so it is
  // deterministic against input order.
  const parentsOf = new Map<string, string[]>();
  for (const edge of graph.parentEdges) {
    const existing = parentsOf.get(edge.child) ?? [];
    for (const parent of edge.parents) {
      existing.push(parent);
    }
    parentsOf.set(edge.child, existing);
  }

  const generations: KnownAncestorGeneration[] = [];
  const visited = new Set<string>([rootId]);
  let frontier: string[] = [rootId];
  let totalKnown = 0;

  for (let generation = 1; generation <= maxGenerations; generation += 1) {
    const nextFrontier: string[] = [];
    for (const person of frontier) {
      for (const parent of parentsOf.get(person) ?? []) {
        if (!visited.has(parent)) {
          visited.add(parent);
          nextFrontier.push(parent);
        }
      }
    }

    if (nextFrontier.length === 0) {
      break;
    }

    const known = nextFrontier.length;
    const total = 2 ** generation;
    totalKnown += known;
    generations.push({
      generation,
      known,
      total,
      fraction: round4(known / total),
    });
    frontier = nextFrontier;
  }

  return { rootId, maxGenerations, generations, totalKnown };
}
