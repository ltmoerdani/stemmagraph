# GOAL Contract v358-STG-FAMILY-ISLANDS phase i (pure, 22 Oct 2026, PM Ardi)

## Anchor and PM verification status (first-hand, wake-120)

- Concept anchor: connected components over the parentage graph (family islands), the tree-statistics pattern of the magicsunday/webtrees-statistics module that already anchors the v349 to v357 series. There is no explicit FamilyIslands module in the anchor repo (the Calc inventory was verified by PM on 22 Oct 2026 via the GitHub API): this is an independent PM derivation from the same graph-statistics method, the precedent being the v356 PartnershipChains and v357 GenerationDepth derivations.
- Semantics: an island = a connected component in the UNDIRECTED graph of parentage edges (childId-parentId). Two nodes are connected when they link directly or transitively through parentage edges in any direction. Example: grandparent-parent-child-grandchild form one island even though the edges consistently point from child to parent.
- Anti-dup CLEAN first-hand: grep family-island and familyIsland: NONE in src/. Substantively different from partnership-reach.ts v356 (the marriage graph of partners, hub degree and diameter metrics) and from consanguinity.ts (blood relation to one ancestor): this module is a parentage graph, outputting island sizes and counts.
- Branch base: origin/develop 09a6647 (v357 merged wake-120, origin AND github identical, verified by ls-remote).

## AC

1. EXACTLY 2 NEW files: src/lib/stats/family-islands.ts and src/lib/stats/family-islands.test.ts. FORBIDDEN to change other files, FORBIDDEN to touch the lockfile.
2. PURE module: no imports at all, no I/O, no Date, no random, deterministic.
3. Module API: computeFamilyIslands(edges: ParentageEdge[]) with export interface ParentageEdge { childId: string; parentId: string }.
4. Output FamilyIslandsResult { islandCount: number; largestIslandSize: number; distribution: Array<{ size: number; count: number }>; nodeCount: number }. islandCount = the number of islands (a graph with no nodes = 0 with an empty distribution array); largestIslandSize = the largest island size (0 when none); distribution = a histogram of island sizes ordered by size ascending, without entries of count 0; nodeCount = every unique node from the edges.
5. Duplicate edges are deduped before analysis (v282 and v357 pattern). Nodes only appear from the edges: every node has at least one edge, so an island is at least size 2.
6. Strict indexed parsing with the family-islands prefix (v349 to v357 pattern): edges not an array, entry not an object, childId or parentId not a string or an empty string: THROWN as an indexed Error. There are no options in this goal.
7. Deterministic: BFS traversal starting from the smallest unvisited node id, neighbours sorted by id ascending; the input order of edges does not change the result at all.
8. Vitest, at least 16 cases, covering: empty edges (islandCount 0, empty distribution, largest 0); one island of two nodes; one island as a 4-node chain; two separate islands; a transitive 5-node connectivity chain as one island; a parentage diamond; a shared node with two parents merging the islands (the father and mother of the same child, two families of origin become one island); duplicate edges deduped; opposite-direction edges treated as the same (child-parent vs parent-child deduped into one undirected edge); shuffled input order deterministic; empty childId throws; empty parentId throws; entry not an object throws; edges not an array throws; correct distribution for islands of size 3 and size 2; a large case with 200 nodes in one chain as one island, nodeCount 200.
9. Gates: npx vitest run src/lib/stats/family-islands.test.ts all passing; npx vitest run src/lib/genealogy not regressed; npm run build rc 0; npx tsc --noEmit rc 0; npx eslint on both files rc 0; 0 em dash in the diff.
10. Granular commits on branch improve/stg-v358-family-islands, the first commit before minute 10, push origin after each commit. FORBIDDEN to self-merge into develop, FORBIDDEN to touch main and staging, QA R1 by PM once the push is stable.

## Sources

- https://github.com/magicsunday/webtrees-statistics (Calc inventory verified 22 Oct 2026)
- https://raw.githubusercontent.com/magicsunday/webtrees-statistics/main/src/Repository/PartnershipChainsRepository.php (the graph-statistics consumption pattern per component)
