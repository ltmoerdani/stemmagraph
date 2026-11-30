/**
 * Pure connected-components module for GOAL v294 phase i.
 *
 * No imports except types from family-graph (which is also
 * pure). Components are computed over the FAM relation graph only: nodes are
 * personIds, and edges are read from two FamilyGraph sources: ParentEdge
 * (FAMC, child to each parent, both directions) and UnionNode.spouses
 * (FAMS, partners in one FAM chained together). PM salvage decision 18 Oct:
 * contract v294 mentions partner relations, FAMC children, FAMS parents; GEDCOM FAM
 * semantics unify HUSB WIFE CHIL in one record, so a childless couple is still one
 * component. An individual without edges forms its own component of
 * size 1.
 *
 * BFS traversal with a visited set (pattern v292 tree-health.ts,
 * Gramps findloop precedent) so an A-B-A cycle stops without
 * hanging and a duplicate-ancestor DAG is still counted once.
 * Term anchor: Tree health tab in the
 * MagicSunday/webtrees-statistics README.
 */

import type { FamilyGraph } from './family-graph';

export interface TreeComponent {
  /** Component members, in BFS discovery order from the personIds seeds. */
  members: string[];
  size: number;
}

export interface ConnectedComponentsResult {
  components: TreeComponent[];
  componentCount: number;
  largestSize: number;
  largestFraction: number;
}

/**
 * Undirected adjacency from ParentEdge and UnionNode.spouses.
 * Parent edges are built in both directions (child to parent, parent to
 * child); partner edges chain spouses[i] to spouses[j]
 * for each consecutive pair within one FAM; a union without two
 * partners produces no edge from that union itself.
 */
function adjacencyFromParentEdges(graph: FamilyGraph): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const edge of graph.parentEdges) {
    for (const parent of edge.parents) {
      const fromChild = map.get(edge.child) ?? [];
      fromChild.push(parent);
      map.set(edge.child, fromChild);
      const fromParent = map.get(parent) ?? [];
      fromParent.push(edge.child);
      map.set(parent, fromParent);
    }
  }
  for (const node of graph.unions) {
    for (let i = 1; i < node.spouses.length; i += 1) {
      const prev = node.spouses[i - 1];
      const curr = node.spouses[i];
      if (!prev || !curr) {
        continue;
      }
      const toCurr = map.get(prev) ?? [];
      toCurr.push(curr);
      map.set(prev, toCurr);
      const toPrev = map.get(curr) ?? [];
      toPrev.push(prev);
      map.set(curr, toPrev);
    }
  }
  return map;
}

/**
 * Connected components over the FAM relation graph. Seeds run in
 * personIds insertion order so the result is deterministic against
 * declaration order. Component order: size desc, tie-break by first
 * member (personIds order) asc. largestSize 0 and
 * largestFraction 0 on an empty graph; largestFraction is
 * largestSize divided by the total number of individuals.
 */
export function computeConnectedComponents(
  graph: FamilyGraph,
): ConnectedComponentsResult {
  const adjacency = adjacencyFromParentEdges(graph);
  const visited = new Set<string>();
  const components: TreeComponent[] = [];

  for (const seed of graph.personIds) {
    if (visited.has(seed)) {
      continue;
    }
    visited.add(seed);
    const members: string[] = [seed];
    let frontier: string[] = [seed];
    while (frontier.length > 0) {
      const next: string[] = [];
      for (const id of frontier) {
        for (const neighbor of adjacency.get(id) ?? []) {
          if (!visited.has(neighbor)) {
            visited.add(neighbor);
            members.push(neighbor);
            next.push(neighbor);
          }
        }
      }
      frontier = next;
    }
    components.push({ members, size: members.length });
  }

  components.sort((a, b) => {
    if (b.size !== a.size) {
      return b.size - a.size;
    }
    const firstA = a.members[0] ?? '';
    const firstB = b.members[0] ?? '';
    if (firstA < firstB) {
      return -1;
    }
    return firstA > firstB ? 1 : 0;
  });

  const total = graph.personIds.length;
  const largestSize = components.length > 0 ? components[0].size : 0;
  const largestFraction = total > 0 ? largestSize / total : 0;

  return {
    components,
    componentCount: components.length,
    largestSize,
    largestFraction,
  };
}
