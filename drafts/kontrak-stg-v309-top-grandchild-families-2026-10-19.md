# CONTRACT v309-STG-TOP-GRANDCHILD-FAMILIES PHASE I (19 Oct 2026, PM Ardi)

Item: statistics ranking families by GRANDCHILD count (two steps down).
Source: Sena wake-64 draft validated by PM, anchor magicsunday/webtrees-statistics FamilyRankingRepository::topGrandchildFamilies (COUNT grandchildren group by f_id, order count DESC tie f_id ASC; webtrees core comment N+1 GH-115).

## SCOPE: EXACTLY 2 NEW files, add-only
1. `src/lib/stats/top-grandchild-families.ts` pure module:
   - `export interface GrandchildFamilyInput { familyId: string; grandchildIds: string[] }`
   - `export interface RankedGrandchildFamily { familyId: string; grandchildCount: number }`
   - `export function topGrandchildFamilies(families: GrandchildFamilyInput[], topN = 10): RankedGrandchildFamily[]`
   - Dedup MANDATORY inside the module: a Set per family over grandchildIds (a grandchild reachable through two children or through a two-parent position counts ONCE).
   - count = Set size; families with count 0 do NOT enter the output.
   - Order grandchildCount DESC, tie familyId ASC, then a stable slice(0, topN).
   - topN <= 0 gives an empty array. Empty input gives an empty result. Fully deterministic.
   - DIFFERENT from v300 (direct children) and v304 (children per person): a two-steps-down metric.
2. `src/lib/stats/top-grandchild-families.test.ts`, min 12 explicit cases:
   basic ranking across 2 generations; tie-break familyId asc; dedup of a grandchild through 2 children (double link); dedup of the two-parent position; a child without FAMS contributes zero (an empty list does not enter); all empty gives an empty result; topN truncates stably; topN 0 and negative give empty; topN 1; count 0 families do not enter; stable order across slices; the differentiating case vs v300 (a family with many children but few grandchildren loses to a family with many grandchildren).

## PROHIBITIONS
Without touching: family-graph.ts, existing stats modules (top-largest-families, most-children-per-person, children-per-family, etc.), storage, schema, server, UI adapter, StatsSidebar, i18n, lockfile. Phase ii route wiring + phase iii StatsSidebar follow once phase i is merged. Self-merge into develop is FORBIDDEN.

## GATES (mirror v298 v304)
npm ci; build rc 0 (npm run build) BEFORE vitest; dedicated 12/12; regression src/lib/genealogy + src/lib/stats with NO substantive failures (serial rerun when load-flaky, precedent pattern); tsc rc 0; eslint delta rc 0; em dash 0; scope EXACTLY 2 new files. Early commit at minute 5-10, push after each file, heredoc fallback when file_write fails silently.

## FLOW
branch `improve/stg-v309-top-grandchild-families` from origin/develop 71d1758 (already prepared by PM, the contract travels on the branch). SERIAL dispatch after the v307 verdict or salvage, to avoid a working-tree clash with the same executor. QA R1 by PM once the push is stable, or the 75-minute salvage threshold.
