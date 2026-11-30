# CONTRACT v322-STG-AVG-LIFESPAN-SEX-CENTURY PHASE I (2026-10-20)

PM: Ardi. Executor: fullstack (Raka). Branch: improve/stg-v322-avg-lifespan-sex-century from origin/develop 9419863. Self-merge into develop is FORBIDDEN (the v318-v320 process violations are recorded: the executor does NOT merge, it commits and pushes to the task branch only, then reports and waits for PM).

## Anchor
wt_statistic.php line 473 getAverageLifespanBySexAndCentury(): LineChartPayload, minimum sample guard 10 (improver inventory wake-70 and wake-81, verified first-hand). Semantics: mean age at death per sex per birth-century cohort.

## Anti-dup
Grep lifespan in src/lib/stats/ and server/ (PM first-hand 20 Oct 13:1x): the only existing modules are living-stats (living people, NOT age at death), dependency-ratio, mortality-anomalies (anomaly z-score, NOT a mean), birth-heatmap death-heatmap (month matrices). v299 age-at-death.ts is a decade-band distribution WITHOUT a sex split and WITHOUT a century cohort, substantively different. v322: NONE in GOAL_HISTORY drafts and src. CLEAN.

## Scope (exactly 3 files)
1. src/lib/stats/avg-lifespan-sex-century.ts (new, PURE module: no server/ imports, no prisma, no fetch)
2. src/lib/stats/avg-lifespan-sex-century.test.ts (new, vitest)
3. drafts/kontrak-stg-v322-avg-lifespan-sex-century-2026-10-20.md (already on the branch, do not change it)
Lockfile and package.json are FORBIDDEN to change.

## Behaviour specification
Input: an array LifespanEntry { sex: 'M' | 'F' | 'U' | null, birthYear: number | null, deathYear: number | null }.

Two clearly separated inspection layers (v308/v318/v319/v320/v321 pattern):
- The strict parser parseLifespanEntries THROWS Error with the field name and the element index for a wrong payload shape (not an array, element not an object, sex outside the M F U null enum, birthYear or deathYear not number/null). A silent filter at the parser level is FORBIDDEN.
- Valid invalid data is counted, not thrown: birthYear null, deathYear null, birthYear <= 0 (BCE guard), deathYear < birthYear (negative age); deathYear == birthYear counts as valid age 0.

Cohort filter: sex 'U' or null is skipped from the cells and counted in excludedUnknown. Age = deathYear - birthYear (plain integer years, no anniversary correction). Cohort century from the BIRTH YEAR: bucket = floor(birthYear / 100) * 100, label "<start>-<start+99>", example 1800-1899.

Guard: MIN_SAMPLES = 10 (export const). A century x sex cell with sampleSize < 10 returns null, not a mean.

Output AvgLifespanPayload:
- sexes: fixed tuple ['F', 'M']
- centuries: array { start: number, label: string } ascending by start, only centuries holding at least 1 valid sample
- matrix: (number | null)[][] rows aligned with centuries, column index 0 = F, 1 = M; value = mean age rounded to 1 decimal, null when the sample is below the guard
- sampleSizes: number[][] of the same shape, the sample count per cell
- validLifespans: number, invalidLifespans: number, excludedUnknown: number

Output semantics: an empty input or an all-invalid input still returns the intact payload { sexes: ['F','M'], centuries: [], matrix: [], sampleSizes: [], validLifespans: 0, invalidLifespans: N, excludedUnknown: N } without throw.

Deterministic: centuries ordered ascending by start, input order does not change the output.

## Tests (target 16 to 20 cases)
Century boundaries: 1899 (century 1800-1899), 1900 (century 1900-1999), 1800; guard: a 9-sample cell null, a 10-sample cell the mean; mean rounded to 1 decimal; sexes M and F land in the right columns; sex U and null land in excludedUnknown; negative age invalid; birthYear 0 and negative invalid; birthYear or deathYear null invalid; the parser throws for a non-array, a non-object element, sex 'X', a wrong number type, naming the field and index in the message; age 0 valid; multiple centuries ascending; determinism across two runs with a shuffled order giving an identical result; empty input gives the intact payload.

## Gates (every one mandatory to pass)
1. npx vitest run src/lib/stats/avg-lifespan-sex-century.test.ts : all pass
2. npm run build : rc 0
3. npx tsc --noEmit : rc 0
4. npx eslint src/lib/stats/avg-lifespan-sex-century.ts src/lib/stats/avg-lifespan-sex-century.test.ts : rc 0
5. em dash (U+2014): 0 in both new files
6. git diff vs develop: exactly 3 files, lockfile NOT changed

Known baseline: a full parallel regression with 5 inherited failing test files (passing on a serial rerun), mandatory not to grow. Early commit at minute 5 to 10. Explicit push to the origin branch. Report: branch name, commit hash, gates output.
