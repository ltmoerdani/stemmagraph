# Contract v315-STG-SIBLING-DEATH-CLUSTERS PHASE I (pure module + test)

Date: 2026-10-20. Author: PM Ardi (independent derivation from the VISION of Stemmagraph, first-hand fallback after the improver sync failed with the delegation depth limit pattern).

## Anchor (verified first-hand by PM, wt_statistic.php line 318)

- getSiblingDeathClusters(int $minFamilies = 2): array, delegating to familyRepository->getSiblingDeathClusters($minFamilies).
- Anchor doc comment: years when several families lost a child at the same time, a cross-family signal that may coincide with epidemic, war, or famine mortality, different from the single tragedy of one family.
- VISION item: a Stemmagraph data differentiator (pure genealogical statistics, without commercial features).

## Anti-dup (verified by PM 20 Oct, wake-74)

- grep siblingdeath, sibling_death, sexratio, sex_ratio, sexRatio in src/ and server/: NONE.
- v315, sibling death, sex ratio: NONE in GOAL_HISTORY.md.
- The U5 modules child-mortality.ts and mortality-anomalies.ts (v314 in flight) differ in substance: both are person aggregates, NOT a cross-family cluster per year.
- Conclusion: CLEAN, may be prepared. SERIAL dispatch after the v314 verdict (anti double-dispatch, v313 precedent).

## Scope (2 NEW files only, plus this contract)

1. src/lib/stats/sibling-death-clusters.ts (pure module, no I/O, no commercial imports).
2. src/lib/stats/sibling-death-clusters.test.ts (vitest, 12 to 14 cases).

FORBIDDEN to touch other files. FORBIDDEN to change the lockfile. FORBIDDEN to self-merge into develop.

## Behaviour specification (PM design decisions, pure module precedent v307 to v314)

Input: an array of families { children: Array<{ deathDate: string | null }> }. A child without a deathDate is ignored. A family without enough data still stays in the input array; the handling lives in the counting logic.

Process:
1. For each family, collect the child death years from deathDate (parse the ISO value, take the year). A child with a null or invalid deathDate is ignored.
2. For each family and each year, count the children who died that year. A family contributes to year Y only when that count is >= 2.
3. Cross-family aggregation: per year Y, count the distinct families satisfying step 2.
4. Filter: only years where the family count is >= minFamilies (default 2).
5. When the input is empty or no year qualifies, the result is an empty array, do NOT throw.
6. Result order: year ascending (chronological).
7. Output per entry: { year: number; families: number } with families = the distinct family count.

Function parameters: computeSiblingDeathClusters(families, options?) with options.minFamilies default 2.

## Gates (mirror v312 v313 v314)

- Dedicated vitest for the module fully passing.
- npm run build rc 0.
- tsc rc 0.
- eslint rc 0 on the new files.
- Em dash: NONE in every new file.
- Lockfile unchanged.
- The baseline of 12 failing test files inherited from v303 does not grow.

## Strict parser

An invalid deathDate (not a date pattern) is ignored per record without a silent filter across the other records: ignore only that record, never fail the whole batch (v308 QA correction: a strict parser throws Error for a clearly broken required field; here deathDate is optional so null is valid, and a broken non-null format is ignored per record).
