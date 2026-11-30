# CONTRACT V326-STG-CONSANGUINITY PHASE I (PM Ardi, 20 Oct 2026)

Item: pure consanguinity module, MARR pairs sharing an ancestor, degree classification.

## Anchor
- Improver research 20 Oct: PLOS ONE Alvarez & Ceballos 2009 (inbreeding in European dynasties), Wikipedia Pedigree collapse (Gunderson, Habsburg). The degree bands are an internal contract design (improver: no institutional standard tabulation exists, internal band pattern v318 v319).
- Not a duplicate: v296 known-ancestors measures ancestor completeness from ONE root; v313 surname-marriage-matrix is name-based; v326 measures the blood relation BETWEEN the two spouses of one union.

## Scope (ADD-ONLY 2 new files)
1. `src/lib/stats/consanguinity.ts` pure module, no imports at all except the `FamilyGraph` type from `../genealogy/family-graph`.
2. `src/lib/stats/consanguinity.test.ts` vitest, min 14 cases.

Touching other files is FORBIDDEN, changing the lockfile/package.json is forbidden.

## Behaviour specification
- Input: `FamilyGraph` (unions with spouses, parentEdges from child to parent).
- Per union with EXACTLY 2 spouses of different ids: compute the generation distance from each spouse to ALL ancestors including itself (self distance = 0, going up via parentEdges, BFS).
- Common ancestor = the intersection of the two spouses' ancestor sets (including self).
- k = the MINIMUM value over all common ancestors c of dist(a,c) + dist(b,c). k >= 1 for spouses with different ids.
- Output `ConsanguinityResult`: `unionsEvaluated` (unions with exactly 2 different spouses), `unionsSkipped` (every other union), `unionsWithCommonAncestor`, `proportionPct` (100 * with / evaluated, round 1 decimal; evaluated 0 -> 0), `degreeCounts` array `{ k, count }` ordered by k ascending, only k with count > 0.
- Deterministic: union order follows the input fam order; no random, no Date, no I/O.
- Empty graph or no valid union: a zero result, without throwing.
- A ParentEdge cycle is impossible (genealogical data is a DAG), but BFS stays safe via a visited set per root.

## MANDATORY tests (minimum)
Empty graph; union with 1 spouse; union with 3 spouses; a pair without a common ancestor; full siblings k=2; first cousins k=4; parent-child k=1; uncle-nephew k=3; a pair with TWO common ancestor paths takes the minimum k; a remarriage of two unions with the same pair counted separately; proportionPct rounded to 1 decimal; degreeCounts ascending; unionsSkipped correct; graph without parent edges (no k).

## Gates (mirror v324 v325)
- `npx vitest run src/lib/stats/consanguinity.test.ts` fully green.
- `npm run build` rc 0 (including the pure-core guard).
- `npx tsc --noEmit` rc 0.
- `npx eslint` over the 2-file scope, NO findings.
- Em dash 0 across the whole diff. NO commercial pattern.

## Process
- Branch `improve/stg-v326-consanguinity` (ALREADY on origin, contract as the first commit). USE this branch, do NOT create a new one.
- Sync first: `git fetch origin && git checkout improve/stg-v326-consanguinity && git merge origin/develop` when develop has moved.
- Early commit, target minute 5 to 10. Granular commits. Push every commit.
- SELF-MERGING into develop is FORBIDDEN. The self-merge violations v318 v319 v320 v325 are already recorded in BOARD; your work is still adopted but the violations are recorded. Wait for the PM merge order.
- Report: branch name, commit hash, gates results, file names.
