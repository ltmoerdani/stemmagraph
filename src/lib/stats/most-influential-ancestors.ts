import type { FamilyGraph } from '../genealogy/family-graph';

export interface InfluentialAncestor {
  personId: string;
  descendantCount: number;
}

const DEFAULT_TOP_N = 10;

/**
 * Ranking of the most influential ancestors by the number of transitive
 * descendants. A candidate is every person recorded as a parent on at least
 * one parentEdge. The downward BFS traversal uses a global first-touch
 * visited set, so a person reached through several paths (pedigree collapse)
 * still counts once per person.
 *
 * Results are ordered descendantCount descending, tie-break personId
 * ascending. A person without descendants does not enter the results. A call
 * with topN <= 0 returns an empty array. A pure and deterministic function.
 */
export function mostInfluentialAncestors(
  graph: FamilyGraph,
  topN: number = DEFAULT_TOP_N,
): InfluentialAncestor[] {
  if (topN <= 0) {
    return [];
  }

  const childrenByParent = new Map<string, string[]>();
  const candidates = new Set<string>();

  for (const edge of graph.parentEdges) {
    for (const parent of edge.parents) {
      candidates.add(parent);
      const children = childrenByParent.get(parent);
      if (children) {
        children.push(edge.child);
      } else {
        childrenByParent.set(parent, [edge.child]);
      }
    }
  }

  const ranked: InfluentialAncestor[] = [];

  for (const personId of candidates) {
    // The candidate itself is marked visited from the start so the walk back
    // up does not let a person count themselves as a descendant.
    const visited = new Set<string>([personId]);
    const queue: string[] = [personId];
    let head = 0;
    let count = 0;

    while (head < queue.length) {
      const current = queue[head];
      head += 1;
      const children = childrenByParent.get(current);
      if (!children) {
        continue;
      }
      for (const child of children) {
        if (visited.has(child)) {
          continue;
        }
        visited.add(child);
        count += 1;
        queue.push(child);
      }
    }

    if (count > 0) {
      ranked.push({ personId, descendantCount: count });
    }
  }

  ranked.sort((a, b) => {
    if (b.descendantCount !== a.descendantCount) {
      return b.descendantCount - a.descendantCount;
    }
    if (a.personId < b.personId) {
      return -1;
    }
    if (a.personId > b.personId) {
      return 1;
    }
    return 0;
  });

  return ranked.slice(0, topN);
}
