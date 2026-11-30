# CONTRACT v323-STG-DEATH-BOXPLOT PHASE I (PM: Ardi, 20 Oct 2026)

## Identity
- Project: Stemmagraph | Item: v323 | Branch: improve/stg-v323-death-boxplot (from origin/develop 224fdea)
- Source: Sena GOAL-323 draft (drafts/draft-goal-323-age-death-boxplot-2026-10-20.md), validated by PM.
- Anchor: the Life span pattern of the webtrees-statistics module (a boxplot per century is customary); the nearest PHP anchors are getAgeAtDeathDistribution (wt_statistic.php line 464, decade bands) and getAverageLifespanBySexAndCentury (line 473, century cohorts). v323 = a quartile distribution per century cohort, complementing v322 (mean) and v299 (decade bands).
- Anti-dup: grep boxplot/quartile: NONE in src/lib/stats and server; NO v323 in GOAL_HISTORY. v299 differs in substance (decade frequency bands), v322 differs (mean per sex), v307 survival curve differs (surviving proportion).

## Scope (ADD-ONLY, 2 new files + this contract)
- src/lib/stats/death-boxplot.ts (PURE module, no server/ imports, no prisma, no fetch/network)
- src/lib/stats/death-boxplot.test.ts (dedicated vitest)

## Behaviour specification
1. Input: an array DeathEntry { sex: M|F|U|null, birthYear: number|null, deathYear: number|null } (mirror of the v322 LifespanEntry pattern).
2. Strict parser, v308 to v322 pattern: a wrong payload shape (not an array, element not an object, sex outside the enum, a year that is not number/null) THROWS Error with the field name and index. Valid invalid data is counted: null year, birthYear <= 0 (BCE guard), deathYear < birthYear -> invalidLifespans. Age 0 is valid.
3. Age = deathYear - birthYear (plain integer, no anniversary correction, consistent with v322). Cohort century from the BIRTH year: floor(birthYear/100)*100, label "<start>-<start+99>" (consistent with v322).
4. MIN_SAMPLES = 10. A century cell with fewer than 10 samples: all five statistics null (min,q1,median,q3,max), sampleSize still reported.
5. Quartiles by the linear interpolation method R type 7 (deterministic, fixed by this contract): sort samples ascending; position h = (n-1)*p; lower = floor(h); frac = h - lower; value = arr[lower] + frac * (arr[lower+1] - arr[lower]) with the index clamped to [0, n-1]. q1 p=0.25, median p=0.5, q3 p=0.75. min/max = the first/last element without interpolation.
6. Output DeathBoxplotPayload { centuries: { start:number, label:string }[], cells: { centuryStart, label, min, q1, median, q3, max, sampleSize }[], validLifespans, invalidLifespans, excludedUnknown }. Sex U/null is skipped from the cells and counted in excludedUnknown (consistent with v322). Only centuries with at least 1 valid sample appear in cells, ordered by centuryStart ascending. Empty input: the intact payload without throw.
7. Deterministic: sort ascending before the quartiles; input order does not change the output; NO randomness, NO system clock.

## Gates (mirror v322)
- npm ci (do NOT change the lockfile); npm run build rc 0; npx tsc --noEmit 0; npx eslint on the 2 new files rc 0; em dash 0 across the whole diff.
- Dedicated vitest fully passing; at least 14 cases covering: sample guard (9 vs 10), century boundary bucketing (1899/1900/1901, 2000), odd and even n, R type 7 quartiles hand-computed, an outlier does not shift the median, strict parser throws, the invalid/excludedUnknown counters, determinism across input order, empty input.

## MANDATORY GIT RULES
1. git checkout develop && git pull origin develop (must be 224fdea).
2. git checkout -b improve/stg-v323-death-boxplot.
3. Work according to this specification, granular commits, push origin branch.
4. Before finishing: git merge develop into the branch, resolve any conflict, push.
5. Self-merging into develop is FORBIDDEN and pushing main/staging is FORBIDDEN. Report: repo, files changed, gates results, branch name. Early commit (minute 5-10) so progress stays visible.
