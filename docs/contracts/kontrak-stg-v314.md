# Contract v314-STG-MORTALITY-ANOMALIES PHASE I (pure module + test)

Date: 2026-10-20. Author: PM Ardi (independent derivation from the VISION of Stemmagraph, first-hand fallback after the third consecutive improver sync timeout).

## Anchor (verified first-hand by PM)

- wt_statistic.php line 579: getMortalityAnomalies(float $zScoreThreshold = 2.0, int $topN = 10): array, delegating to lifeSpanRepository->mortalityAnomalies($zScoreThreshold, $topN).
- Anchor doc comment: years whose death count deviates from the surrounding baseline, a statistical fingerprint of epidemic, war, or famine years, ranked by standard score descending.
- VISION item: a Stemmagraph data differentiator (pure genealogical statistics, without commercial features).

## Anti-dup (verified by PM 20 Oct)

- grep mortalit in src/ server/ only touches child-mortality.ts (the U5 module, different substance: under-5 child mortality per century cohort, NOT a yearly z-score anomaly).
- grep zscore|z-score|zScore: NONE in src/ and server/.
- anomal in generation-length.ts is only a comment, NOT a module.
- v314|mortality-anomal: NONE in GOAL_HISTORY.md.
- Conclusion: CLEAN, may be dispatched.

## Scope (2 NEW files only, plus this contract)

1. src/lib/stats/mortality-anomalies.ts (pure module, no I/O, no commercial imports).
2. src/lib/stats/mortality-anomalies.test.ts (vitest, 12 to 14 cases).

FORBIDDEN to touch other files. FORBIDDEN to change the lockfile. FORBIDDEN to self-merge into develop.

## Behaviour specification (PM design decisions, pure module precedent v307 to v313)

Input: an array of persons { deathDate: string | null } (an ISO date or null, input pattern v267/v310). A person without a deathDate is ignored.

Process:
1. Count deaths per calendar year from the deathDate year.
2. Baseline range: every year from the minimum death year to the maximum (zero-filled; a year without deaths still counts with 0).
3. mean = the average count over the whole range; stdev = the POPULATION standard deviation (divisor N, NOT N-1) over the same range.
4. zScore per year = (count - mean) / stdev; when stdev === 0 (or the range is empty) the result is an empty array, do NOT produce NaN, do NOT throw.
5. Filter zScore >= zScoreThreshold (default 2.0).
6. Ordering: zScore descending; tie-break year ascending.
7. Truncate to topN (default 10).

Output per entry: { year: number; deaths: number; mean: number; stdev: number; zScore: number } with mean 2 decimals, stdev 2 decimals, zScore 2 decimals (Math.round x100 / 100, one consistent way).

## Input robustness (strict parser, the MANDATORY v308 QA correction pattern)

- deathDate neither a string nor null: THROWS Error (NOT a silent filter).
- deathDate a string that fails to parse as a valid date: THROWS Error.
- deathDate with a year outside 1 to 9999: THROWS Error.
- Empty array: returns an empty array (NOT a throw).

## Gate (every one mandatory to pass before reporting)

1. npm ci without changing package-lock.json (verify git status --porcelain package.json package-lock.json is empty).
2. npx vitest run src/lib/stats/mortality-anomalies.test.ts passes every case.
3. Regression baseline: the 12 failing test files inherited from the v303 wiring must NOT grow (count the suite fail total, compare).
4. npm run build exit 0.
5. npx tsc --noEmit exit 0.
6. npx eslint src/lib/stats/mortality-anomalies.ts src/lib/stats/mortality-anomalies.test.ts: no findings.
7. Em dash 0 across the new files (check the U+2014 character).
8. Granular commits with clear messages, push to the branch.

## Git (MANDATORY, in order)

1. git checkout develop && git pull origin develop in the repo /home/zeroclaw/projects/stemmagraph (must be 4824fd9 or newer).
2. Create the branch improve/stg-v314-mortality-anomalies FROM develop.
3. Work per the scope and specification above.
4. Granular commits + push origin to that branch.
5. Before reporting: git merge develop into the branch (resolve if needed), push again.
6. Report: repo, files changed, results of every gate (real numbers), branch name.

FORBIDDEN to merge into develop (merging only on a PM order after QA). FORBIDDEN to touch main and staging.
