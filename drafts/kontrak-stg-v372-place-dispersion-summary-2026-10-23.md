# Contract Stemmagraph v372 phase i: place-dispersion-summary

Date: 23 Oct 2026 (wake-132). Author: PM Ardi. Executor: fullstack (Raka). Branch: improve/stg-v372-place-dispersion-summary from develop 4fc41c9. Self-merge is FORBIDDEN.

## Item

PURE place dispersion statistics module: the spread of the number of distinct PLAC values per person, pillar Places statistics of VISION-stemmagraph. Mirror of the webtrees-statistics anchor wt_statistic.php line 589 dispersionSummary(), which delegates to PlaceDispersionRepository::dispersionSummary().

## First-hand anchor (PM access 23 Oct 2026, raw.githubusercontent.com/magicsunday/webtrees-statistics/main/src/Repository/PlaceDispersionRepository.php)

1. Repository output: PlaceDispersionSummary { average, sampled, distribution }.
2. distribution bucket keys "1", "2", "3", "4", "5+" (DISTRIBUTION_MAX = 5; distinct >= 5 lands in "5+").
3. People without distinct PLAC values (distinct = 0) are silently excluded from sampled and the distribution (they do not drag the average to zero).
4. average = round(totalPlaces / sampled, 2); sampled = 0 yields 0.0.
5. distinct = count(array_unique(trimmed, non-empty)); the comparison is case-sensitive (Berlin and berlin count as two).
6. Every bucket is pre-seeded with 0 so the axis stays continuous even with an empty bucket.

## Stemmagraph adaptation (phase i pure module pattern, a pattern reference NOT a code copy)

Input: a list of entries, ONE per person: { personId: string; places: string[] }. places is the collection of level-1 PLAC values from all events of that person (GEDCOM parsing is NOT the scope of this module).

## AC

1. computePlaceDispersionSummary(entries) is pure: no server/ imports, no prisma, no fetch, no Date, no I/O, deterministic against input order.
2. Dedupe the place values per person: trim first; an empty or whitespace-only string is validly skipped (not an error, consistent with the PHP skip behaviour); dedupe case-sensitive via a Set.
3. People with distinct = 0 are excluded from sampled, totalPlaces and distribution; still not an error.
4. Output: { average, sampled, totalPlaces, distribution }. distribution always holds the five keys "1", "2", "3", "4", "5+" counted 0 as the base (a continuous axis). Bucketing: distinct >= 5 lands in "5+", otherwise the key string(distinct).
5. average = totalPlaces / sampled rounded to 2 decimals, v370/v371 pattern; sampled = 0 yields average 0.
6. Strict indexed parser with the place-dispersion-summary prefix: records not an array, entry not an object, personId not a string, empty personId string, places not an array, a places element not a string, every one THROWS an indexed Error. A duplicate personId across entries is NOT deduped: every entry counts as a separate sample (explicit contract note, consistent with the v371 decision).
7. Dedicated vitest, at least 14 cases: multiple people average and totalPlaces, determinism across a shuffled input order, a single person, empty input (sampled 0, average 0, full zero distribution), every person without places, case-sensitive dedupe, whitespace trim, skip an empty string, boundaries 4 vs 5 vs 7 (buckets "4", "5+", "5+"), 2-decimal rounding, a duplicate personId counted as two samples, parser throws per wrong type (at least 4 cases).
8. Gate: npm run build rc 0, npm run lint 0 errors in the new files, tsc 0, dedicated vitest fully passing standalone, em dash 0 in every file and commit message, scope EXACTLY 3 files (contract + module + test), lockfile NOT changed, PURE CORE clean (NO isPremium/paywall/billing/subscription).

## Anti-dup (verified by PM 23 Oct 2026)

git grep place-dispersion and PlaceDispersion on origin/develop: only migration-distance v319 (a haversine distance band metric in km, different substance) and the v319 contract draft. NONE place-dispersion-summary or the placeDispersionSummary variant. A valid candidate.

## Mandatory workflow

1. git checkout develop && git pull origin develop.
2. The branch improve/stg-v372-place-dispersion-summary ALREADY exists, created by PM from 4fc41c9, and already holds this contract (first commit). Continue on that branch, do NOT create a new branch.
3. Granular commits: module first, test after. Push to origin on EVERY commit (push per commit is MANDATORY).
4. Before reporting: git merge develop into the branch, resolve any conflict, push.
5. Report: branch name, commit hash, numstat, gate results one by one. Merging into develop yourself is FORBIDDEN.
