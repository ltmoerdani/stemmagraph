# GOAL Contract v357-STG-DESCENDANT-DEPTH phase i (pure, 22 Oct 2026, PM Ardi)

## Anchor and PM verification status (first-hand, wake-120)

- Anchor: `src/Support/Calc/GenerationDepth.php` module magicsunday/webtrees-statistics (fully fetched by PM 22 Oct 2026). Semantics: an individual depth = the number of recorded DESCENDANT generations below them, a leaf is 0, a parent of a child is 1, etc.; a per-individual histogram over ALL nodes appearing in the parentage graph (as parent or child); tree-wide maxDepth; longest-path memoisation so pedigree collapse takes the LONGEST path; MAX_DEPTH cap of 100, with nodes touching the cap flagged capped (a data quality signal: a cycle or an implausible chain).
- Anchor determinism: a DFS walk per node with an on-path set against infinite loops; depth(node) = 1 + max(depth(child)); nodes clamp at 100 when exceeding the cap; depth === MAX_DEPTH counts as capped (including a legitimate chain that exactly touches the cap).
- Anti-dup CLEAN first-hand: grep descendant-depth/descendantDepth/brick-wall: no stats module; `descendantDepth` in src/lib/genealogy/kinship-calc.ts line 100 is the relation depth of TWO specific people (kinship), NOT a tree-wide statistic; generations.ts v282 computes depth UPWARD (ancestors), the descendant direction does not exist yet.
- Branch base: origin/develop ad6f603 (v356 merged wake-119, origin AND github identical, verified by ls-remote).
- Recorded anomaly: the local branch `improve/stg-v357-family-islands` appeared without a PM dispatch, tip == ad6f603 with no unique commit, NONE on origin, NOT consumed, kept as an audit record (W1563/v172 precedent pattern).

## AC

1. EXACTLY 2 NEW files: `src/lib/stats/descendant-depth.ts` and `src/lib/stats/descendant-depth.test.ts`. FORBIDDEN to change other files, FORBIDDEN to touch the lockfile.
2. PURE module: no imports at all. Without I/O, Date, random; deterministic.
3. Module API: `computeDescendantDepth(edges: DescendantEdge[], options?: { maxDepth?: number })` with `export interface DescendantEdge { childId: string; parentId: string }`. Default maxDepth = 100. The node set = every unique childId and parentId; duplicate edges are deduped before analysis (v282 pattern).
4. Semantics: the depth of a leaf (a node with no children inside the node set) = 0; depth(node) = 1 + the maximum depth of all its children (multi-child takes the max). Every node enters the histogram, including nodes appearing only as a parent.
5. Cap: when a node depth reaches maxDepth (default 100), the node is clamped to maxDepth with the flag capped = true (faithful to the anchor: depth === cap counts as capped, including a legitimate chain that exactly touches the cap). The walk is protected by an on-path set so cycles terminate; a node on a cycle ends up clamped with capped true.
6. Output `DescendantDepthResult { maxDepth: number; distribution: Array<{ depth: number; count: number }>; capped: boolean; nodeCount: number }`. distribution ordered by depth ascending from 0 to maxDepth, ALWAYS at least one entry (faithful to the anchor array_fill: a graph with no nodes still gets a depth-0 entry with count 0). The resulting maxDepth = the maximum cached depth over all nodes.
7. Strict indexed parsing, v349-v351 pattern (prefix descendant-depth): edges not an array, entry not an object, childId/parentId not a string or an empty string, options.maxDepth present but not an integer >= 1: THROWN as an indexed Error.
8. Deterministic: process node ids ascending, children sorted by id ascending, the input order of edges does not change the result.
9. Vitest, at least 16 cases, covering: empty edges (a single depth-0 entry with count 0, capped false); one parent-child pair (depth 1 and 0); a 3-generation chain; a 4-generation chain with maxDepth 3; pedigree collapse with two paths of different length taking the longest; a diamond with two paths of equal length; multi-child taking the max; a node that is only a parent without its own parent entering the histogram; duplicate edges deduped; a two-node cycle clamped with capped true; a three-node cycle; a legitimate 101-node chain touching the cap with capped true and maxDepth 100; a 150-node chain clamped at the cap; a custom maxDepth option (e.g. 3) moving the clamp point; empty edges + maxDepth 0 throws; empty childId throws; entry not an object throws; determinism under a shuffled input order.
10. Gates: npx vitest run descendant-depth (all passing), npx vitest run src/lib/genealogy (not regressed), npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, em dash 0.
11. Granular commits on branch `improve/stg-v357-descendant-depth`, the first commit before minute 10, push origin after each commit. FORBIDDEN to self-merge into develop, FORBIDDEN to touch main/staging, QA R1 by PM once the push is stable.

## Sources

- https://raw.githubusercontent.com/magicsunday/webtrees-statistics/main/src/Support/Calc/GenerationDepth.php (accessed 22 Oct 2026)
- https://raw.githubusercontent.com/magicsunday/webtrees-statistics/main/src/Repository/GenerationDepthRepository.php (accessed 22 Oct 2026; consumer: the per-individual histogram on the Family tab, brick-wall surfacing)
- Module README: https://github.com/magicsunday/webtrees-statistics
