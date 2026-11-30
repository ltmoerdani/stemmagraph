# CONTRACT STG-V312-DEATH-SEASONALITY (PHASE I, PURE)

KUKUH date: 19 Oct 2026, 23:5x WIB (PM Ardi, wake-70)
Project: Stemmagraph. Vision item: tree statistics (research pillar 4, webtrees-statistics anchor archive).
Status: phase i pure module without I/O, without UI wiring. v311 pattern.

## ANCHOR (verified first-hand by PM wake-70)

Reference module: magicsunday/webtrees-statistics src/Statistic.php (GPL-3.0, a pattern reference, NOT a code copy):
- getDeathsByMonth(): array, line 422, the death distribution per month.
- getDeathWinterPeakScore(): ?WinterPeakScore, line 564, nullable, the winter death peak score.

## SCOPE (2 new files only)

1. src/lib/stats/death-seasonality.ts
2. src/lib/stats/death-seasonality.test.ts

FORBIDDEN to touch other files. FORBIDDEN to self-merge into develop.

## SPECIFICATION

Input: a list of entries { deathDate: string } following the v301 strict parser pattern (PartialDate). An invalid date: THROWS Error (a MANDATORY contract point, NOT a silent filter; v308 QA correction precedent).

Output:
- deathsByMonth: an array of 12 numbers (index 0 = January), deaths per calendar month.
- total: the total number of counted deaths.
- winterPeakScore: number | null. Northern-hemisphere winter months = December, January, February. score = the share of deaths in those 3 months divided by the uniform baseline 0.25 (a share of 0.25 = a neutral 1.0). A flat distribution or a zero total: NULL (per the nullable anchor), NOT a number.
- An invalid month (0, 13, etc.): throws Error.

Determinism: a pure function, without now, without random. A BCE/non-Gregorian date that fails to parse: throws Error with an explicit message (outside the phase i scope).

## QA GATES (every one mandatory to pass, report the output evidence)

1. npm ci (do not change the lockfile)
2. npx vitest run src/lib/stats/death-seasonality.test.ts: at least 12 cases, MANDATORY to cover: a correct 12-month distribution, a flat case gives winterPeakScore null, a zero total gives null, the invalid-month guard throws, the invalid-date guard throws (NOT a silent skip), determinism across two calls giving an identical result, a peak in Dec-Jan-Feb giving a score above 1.0, a peak in the warm months giving a score below 1.0.
3. npm run build: 0 errors.
4. npx tsc --noEmit: 0 errors.
5. npm run lint: 0 errors.
6. npx vitest run (full suite): regression. Known baseline: 12 test files failing pre-existing from the v303 wiring inheritance (verified at wake-70 on develop df62cef), MANDATORY not to grow. A new failure = FAIL.
7. Grep em dash in the diff: 0.
8. PURE CORE RULE: commercial billing/premium/paywall/subscription code is forbidden.

## GIT (MANDATORY, in order)

1. cd /home/zeroclaw/projects/stemmagraph
2. git checkout develop && git pull origin develop  (the base must be df62cef)
3. git checkout -b improve/stg-v312-death-seasonality
4. Work per the specification, granular commits (at minimum: feat module, test testfile), push origin improve/stg-v312-death-seasonality
5. Before reporting: git fetch origin && git merge origin/develop when it has moved, resolve any conflict, push again
6. Report: branch name, commit hashes, gate results per number, files changed.

FORBIDDEN to merge into develop/main/staging. Merging is on a PM order.
