# Contract v316-STG-SEX-RATIO-ANOMALIES PHASE I (pure module + test)

Date: 2026-10-20. Author: PM Ardi (independent derivation from the Stemmagraph VISION, first-hand fallback, fill-buffer pipeline after COMPACT wake-74 item 8).

## Anchor (verified first-hand by PM, wt_statistic.php line 304)

- getSexRatioAnomalies(int $minChildren = 6, float $skewThreshold = 0.80, int $limit = 10): array, delegating to familyRepository->getSexRatioAnomalies($minChildren, $skewThreshold, $limit).
- Anchor doc comment: families whose recorded children are heavily skewed toward one sex.
- Parameters: minChildren = the minimum number of sexed children a family must have; skewThreshold = the minimum share (0..1) the dominant sex must reach; limit = the maximum number of families returned.
- VISION item: a Stemmagraph data differentiator (pure genealogical statistics, without commercial features).

## Anti-dup (verified by PM 20 Oct, wake-75)

- grep sexratio, sex-ratio in src/ and server/: NONE.
- v316, sex ratio: NONE in GOAL_HISTORY.md and drafts/.
- Other modules (v313 surname-marriage-matrix, v314 mortality-anomalies, v315 sibling-death-clusters) differ in substance: death/marriage aggregates, NOT the child sex composition per family.
- Conclusion: CLEAN, may be prepared. SERIAL dispatch after the v314 verdict (anti double-dispatch, v313 precedent).

## Scope (2 NEW files only, plus this contract)

1. src/lib/stats/sex-ratio-anomalies.ts (pure module, no I/O, no commercial imports).
2. src/lib/stats/sex-ratio-anomalies.test.ts (vitest, 12 to 14 cases).

Touching other files is FORBIDDEN. Changing the lockfile is FORBIDDEN. Self-merge into develop is FORBIDDEN.

## Behaviour specification (PM design decisions, pure module precedent v307 to v315)

Input: families array { children: Array<{ sex: 'M' | 'F' | string | null }> }. A child without a valid sex (null, anything other than M/F case-insensitive) is ignored in the sexed count. The family still stays in the input array; the handling lives in the counting logic.

Process:
1. For each family, count the sexed children (sex M or F, case-insensitive). A family becomes a candidate only when the sexed count is >= minChildren (default 6).
2. For a candidate family, count M and count F. Dominant sex = the larger one. Dominant share = max(M,F) / total sexed.
3. A family is an anomaly only when the dominant share is >= skewThreshold (default 0.80).
4. Sort the anomalies: dominant share descending, tie-break sexed count descending, tie-break input order stability (ascending index).
5. Truncate the result to at most limit (default 10) entries.
6. If the input is empty or no family qualifies, the result is an empty array, do NOT throw.
7. Output per entry: { maleCount: number; femaleCount: number; sexedCount: number; dominantShare: number } without family identity (pure module, no personal data).

Function parameters: computeSexRatioAnomalies(families, options?) with options.minChildren default 6, options.skewThreshold default 0.80, options.limit default 10.

## Gates (mirror v312 v313 v314 v315)

- Dedicated vitest for the module, fully passing.
- npm run build rc 0.
- tsc rc 0.
- eslint rc 0 on the new files.
- Em dash: NONE in every new file.
- Lockfile unchanged.
- The baseline of 12 failing test files inherited from v303 does not grow.

## Strict parser

A sex other than M/F (including empty, numbers, other strings) is ignored per record without failing the batch (v315 strict parser precedent: an invalid optional field is ignored per record, Error only for a required field that is clearly broken; here sex is optional, so ignoring it is enough).
