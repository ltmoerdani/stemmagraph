/**
 * Pure tree-health module for GOAL v292 phase i.
 *
 * No imports except types from family-graph (which is also
 * pure). Metrics:
 * 1. computeGenerationDepth: ancestral and descendant generation
 *    depth from the root, bidirectional BFS through parent-child
 *    edges, guarded by a visited set (Gramps findloop precedent).
 * 2. computePedigreeCompleteness: pedigree completeness per
 *    generation. total for generation g is 2^g (theoretical slots), known
 *    = the number of unique blood ancestors filled at that generation
 *    (adopted/foster pedi are not followed), fraction = known/total.
 *
 * Term anchor (v292 contract addendum): "pedigree completeness"
 * is verified as the metric name of the Tree health tab in the
 * MagicSunday/webtrees-statistics README. The term "complete individual"
 * is NOT claimed as a standard term; the definition here is explicitly
 * internal: an individual with a filled ancestor slot at the relevant
 * generation. The 0-to-1 ratio formula follows the convention of the
 * Pedigree Completeness Index literature (methodological precedent, addendum 6),
 * the exact formula is the internal definition [inference].
 * GEDCOM 7 anchor: gedcom.io/terms/v7/INDI-NAME.
 */

import type { FamilyGraph, ParentEdge } from './family-graph';

export interface GenerationDepthResult {
  ancestral: number;
  descendant: number;
}

export interface PedigreeCompletenessRow {
  generation: number;
  known: number;
  total: number;
  fraction: number;
}

const BLOOD_PEDI = 'birth';

function isBloodEdge(edge: ParentEdge): boolean {
  return edge.pedi === undefined || edge.pedi === BLOOD_PEDI;
}

function parentsByChild(graph: FamilyGraph, bloodOnly: boolean): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const edge of graph.parentEdges) {
    if (bloodOnly && !isBloodEdge(edge)) {
      continue;
    }
    const list = map.get(edge.child) ?? [];
    list.push(...edge.parents);
    map.set(edge.child, list);
  }
  return map;
}

function childrenByParent(graph: FamilyGraph): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const edge of graph.parentEdges) {
    for (const parent of edge.parents) {
      const list = map.get(parent) ?? [];
      list.push(edge.child);
      map.set(parent, list);
    }
  }
  return map;
}

/**
 * Bidirectional generation depth from the root. A single node yields
 * { ancestral: 0, descendant: 0 }. An A-B-A cycle stops via the
 * visited set without hanging. Depth is structural: every
 * parent-child edge is counted, including adoption; blood separation only
 * applies to computePedigreeCompleteness.
 */
export function computeGenerationDepth(
  graph: FamilyGraph,
  rootId: string,
): GenerationDepthResult {
  const up = parentsByChild(graph, false);
  const down = childrenByParent(graph);

  const measure = (adjacency: Map<string, string[]>): number => {
    const seen = new Set<string>([rootId]);
    let frontier: string[] = [rootId];
    let depth = 0;
    while (frontier.length > 0) {
      const next: string[] = [];
      for (const id of frontier) {
        for (const neighbor of adjacency.get(id) ?? []) {
          if (!seen.has(neighbor)) {
            seen.add(neighbor);
            next.push(neighbor);
          }
        }
      }
      if (next.length > 0) {
        depth += 1;
      }
      frontier = next;
    }
    return depth;
  };

  return { ancestral: measure(up), descendant: measure(down) };
}

/**
 * Pedigree completeness per generation, generation 1 = parents.
 * total = 2^generation. known = the number of unique individuals reached
 * by the root in exactly `generation` steps upward through blood edges
 * (pedi undefined or birth). Pedigree collapse makes one individual
 * fill more than one slot, so known counts unique individuals, not filled
 * slots (contract case 13: a child of two first cousins, generation 3 known 6 of total 8).
 * The frontier does NOT use a cross-generation visited set because an individual
 * may appear at several generations (DAG collapse); the maxGenerations
 * bound keeps traversal from running forever.
 * maxGenerations 0 yields an empty array.
 */
export function computePedigreeCompleteness(
  graph: FamilyGraph,
  rootId: string,
  maxGenerations: number,
): PedigreeCompletenessRow[] {
  const up = parentsByChild(graph, true);
  const rows: PedigreeCompletenessRow[] = [];
  let frontier = new Set<string>([rootId]);
  for (let generation = 1; generation <= maxGenerations; generation += 1) {
    const next = new Set<string>();
    for (const id of frontier) {
      for (const parent of up.get(id) ?? []) {
        next.add(parent);
      }
    }
    const known = next.size;
    const total = 2 ** generation;
    rows.push({ generation, known, total, fraction: known / total });
    frontier = next;
  }
  return rows;
}
