# CONTRACT V298 STG MOST INFLUENTIAL ANCESTORS PHASE I (PURE)

Date: 2026-10-19. Author: PM Ardi. Status: LOCKED.
Source: VISION-stemmagraph pillar 2 statistics, Sena wake-50 draft buffer (anchor getTopAncestorsByDescendantCount in webtrees Statistic.php, transitive descendant count over the DAG, Lacy 1989 pedigree completeness as secondary anchor).

## SCOPE: EXACTLY 2 NEW FILES

1. `src/lib/stats/most-influential-ancestors.ts`: pure function `mostInfluentialAncestors(graph: FamilyGraph, topN = 10)`. No imports at all except the FamilyGraph type from src/lib/genealogy/family-graph.ts (type-only import).
2. `src/lib/stats/most-influential-ancestors.test.ts`: dedicated test file, min 12 cases.

## SEMANTICS

- Input: FamilyGraph from buildFamilyGraph (v171): personIds, unions, parentEdges.
- Candidate ancestors: every person appearing in parents[] of at least one parentEdge.
- Transitive descendant count: BFS from the candidate downward over parentEdges (parent -> child), GLOBAL first-touch visited set against pedigree collapse, counting unique people.
- Output array ordered by descendantCount DESC, tie-break personId ASC, at most topN entries.
- People with no descendants (0) are EXCLUDED from the result.
- topN <= 0 returns an empty array.
- Fully deterministic: same input, same result.
- default topN = 10.

## TEST, MIN 12 CASES (explicit)

1. single ancestor with a single child counts 1
2. 3-generation chain, the top ancestor counts all transitive descendants
3. a couple with a shared child, both are candidates with the same count
4. pedigree collapse, a duplicated grandparent reachable via 2 paths counts 1 time per person
5. tie-break personId asc
6. ordering by desc count is correct
7. topN truncates the result
8. topN 0 and negative return an empty array
9. graph without parent edges returns an empty result
10. people without children are excluded
11. remarriage, a child from 2 unions still counts once (dedup)
12. determinism: two calls return identical results

## PROHIBITIONS

Do not touch: family-graph.ts, other stats modules, schema, storage, server, adapter, StatsSidebar, i18n, lockfile. Self-merge is FORBIDDEN. Wiring for later phases is FORBIDDEN.

## GATES (mandatory order, mirror v299 v300)

1. Pure core guard 0 hits.
2. npm run build rc 0 BEFORE vitest.
3. Dedicated vitest, min 12/12 passing.
4. Regression run of folder src/lib/genealogy, NO failures (baseline 2106).
5. npx tsc --noEmit rc 0.
6. ESLint on both files rc 0, em dash 0 across the whole delta.
7. git push origin branch, report the SHA.
