/**
 * Generation count (v282 phase i): pure module for computing the number of
 * generations from a list of parent-child relation edges, pillar 2 of
 * VISION-stemmagraph. No server/ imports, no prisma, no fetch, no network.
 *
 * Semantics (firm contract v282, 18 Oct 2026):
 *   A founder without parents has depth 1.
 *   Child depth = 1 + the maximum depth of both parents (multi-parent takes
 *   the max).
 *   generationCount = maximum depth; 0 when there are no edges.
 *   Separate components are computed independently, the global result takes
 *   the max.
 *   A member reachable through two paths takes the maximum depth of the
 *   longest path.
 *
 * Cycles: detected by DFS and broken deterministically. Break order is
 * parentId ascending: of all edges on a cycle, the edge with the smallest
 * parentId is removed first; ties are broken by childId ascending. Every
 * iteration removes exactly one edge so the loop terminates, with no infinite
 * loop. Duplicate input edges are deduped before the analysis.
 *
 * Deterministic: edges and nodes are sorted by ascending id before
 * processing, input order does not change the result.
 *
 * The now? parameter exists for signature uniformity across stats modules
 * (pattern v278); generation depth does not depend on time, so phase i does
 * not use it.
 */

export interface GenerationEdge {
  childId: string;
  parentId: string;
}

export interface GenerationsResult {
  depthByMember: Record<string, number>;
  generationCount: number;
}

/** Canonical edge order: childId asc then parentId asc. */
function compareEdges(a: GenerationEdge, b: GenerationEdge): number {
  if (a.childId !== b.childId) {
    return a.childId < b.childId ? -1 : 1;
  }
  if (a.parentId !== b.parentId) {
    return a.parentId < b.parentId ? -1 : 1;
  }
  return 0;
}

/**
 * Collect unique nodes from the edges, sorted by ascending id. Duplicate
 * edges are deduped via the key childId + separator + parentId.
 */
function normalizeEdges(edges: GenerationEdge[]): GenerationEdge[] {
  const seen = new Set<string>();
  const unique: GenerationEdge[] = [];
  for (const e of edges) {
    const key = `${e.childId}\u0000${e.parentId}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push({ childId: e.childId, parentId: e.parentId });
    }
  }
  unique.sort(compareEdges);
  return unique;
}

/**
 * Detect any one cycle via a coloured DFS over the sorted adjacency. Returns
 * the list of edges lying on the cycle found; an empty array when the graph
 * is acyclic. Node and neighbour traversal is always in id order so the
 * detected cycle is deterministic with respect to the input.
 */
function findCycleEdges(edges: GenerationEdge[]): GenerationEdge[] {
  const childrenOf = new Map<string, string[]>();
  const nodes = new Set<string>();
  for (const e of edges) {
    nodes.add(e.childId);
    nodes.add(e.parentId);
    const list = childrenOf.get(e.parentId);
    if (list) {
      list.push(e.childId);
    } else {
      childrenOf.set(e.parentId, [e.childId]);
    }
  }
  for (const list of childrenOf.values()) {
    list.sort();
  }
  const sortedNodes = [...nodes].sort();

  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color = new Map<string, number>();
  for (const n of sortedNodes) {
    color.set(n, WHITE);
  }

  // Path edges from the DFS root to the current position, for cycle reconstruction.
  const pathEdges: GenerationEdge[] = [];

  const dfs = (id: string): GenerationEdge[] => {
    color.set(id, GRAY);
    const kids = childrenOf.get(id) ?? [];
    for (const child of kids) {
      const edge: GenerationEdge = { childId: child, parentId: id };
      const state = color.get(child) ?? WHITE;
      if (state === GRAY) {
        // Back edge: reconstruct the cycle from the path up to child.
        const cycle: GenerationEdge[] = [edge];
        for (let i = pathEdges.length - 1; i >= 0; i -= 1) {
          cycle.push(pathEdges[i]);
          if (pathEdges[i].parentId === child) {
            break;
          }
        }
        return cycle;
      }
      if (state === WHITE) {
        pathEdges.push(edge);
        const found = dfs(child);
        if (found.length > 0) {
          return found;
        }
        pathEdges.pop();
      }
    }
    color.set(id, BLACK);
    return [];
  };

  for (const n of sortedNodes) {
    if ((color.get(n) ?? WHITE) === WHITE) {
      pathEdges.length = 0;
      const found = dfs(n);
      if (found.length > 0) {
        return found;
      }
    }
  }
  return [];
}

/**
 * Cycle break priority per the contract: parentId ascending, ties broken by
 * childId ascending.
 */
function compareBreakPriority(a: GenerationEdge, b: GenerationEdge): number {
  if (a.parentId !== b.parentId) {
    return a.parentId < b.parentId ? -1 : 1;
  }
  if (a.childId !== b.childId) {
    return a.childId < b.childId ? -1 : 1;
  }
  return 0;
}

/**
 * Break all cycles deterministically: each iteration picks the cycle edge
 * with the smallest parentId (ties by smallest childId) to remove. There are
 * at most as many iterations as edges, so it terminates.
 */
function breakCycles(edges: GenerationEdge[]): GenerationEdge[] {
  let current = edges;
  for (;;) {
    const cycle = findCycleEdges(current);
    if (cycle.length === 0) {
      return current;
    }
    let victim = cycle[0];
    for (const e of cycle) {
      if (compareBreakPriority(e, victim) < 0) {
        victim = e;
      }
    }
    current = current.filter(
      (e) => !(e.childId === victim.childId && e.parentId === victim.parentId)
    );
  }
}

export function computeGenerations(
  edges: GenerationEdge[],
  now?: Date
): GenerationsResult {
  void now; // compat signature, phase i does not depend on time

  const normalized = breakCycles(normalizeEdges(edges));
  const nodes = new Set<string>();
  for (const e of normalized) {
    nodes.add(e.childId);
    nodes.add(e.parentId);
  }
  if (nodes.size === 0) {
    return { depthByMember: {}, generationCount: 0 };
  }

  // parentOf: child to parent list (sorted ascending in normalizeEdges).
  const parentsOf = new Map<string, string[]>();
  for (const e of normalized) {
    const list = parentsOf.get(e.childId);
    if (list) {
      list.push(e.parentId);
    } else {
      parentsOf.set(e.childId, [e.parentId]);
    }
  }

  // Memoized depth, recursion is safe because the graph is already acyclic.
  const depthMemo = new Map<string, number>();
  const depthOf = (id: string): number => {
    const cached = depthMemo.get(id);
    if (cached !== undefined) {
      return cached;
    }
    const parents = parentsOf.get(id) ?? [];
    let maxParent = 0;
    for (const p of parents) {
      const d = depthOf(p);
      if (d > maxParent) {
        maxParent = d;
      }
    }
    const result = maxParent + 1;
    depthMemo.set(id, result);
    return result;
  };

  const depthByMember: Record<string, number> = {};
  let generationCount = 0;
  for (const id of [...nodes].sort()) {
    const d = depthOf(id);
    depthByMember[id] = d;
    if (d > generationCount) {
      generationCount = d;
    }
  }

  return { depthByMember, generationCount };
}
