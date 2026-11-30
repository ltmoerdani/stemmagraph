# GOAL Contract v359-STG-BIRTH-INTERVAL phase i (pure, 22 Oct 2026, PM Ardi)

## Anchor and PM verification status (first-hand, wake-124)

- Concept: birth interval = the spacing between consecutive biological births inside one family (sibling-to-sibling spacing), a standard family demography statistic. The pipeline fill was verified from the wake-86 buffer (20 Oct) and re-reviewed at wake-124.
- Anti-dup CLEAN first-hand wake-124: grep birthInterval / birth.interval: NONE in src/ server/ origin/develop, NONE in drafts/, no similar module in src/lib/stats/ (30 modules inventoried).
- Substantively different from v308 fertility-span (merged): v308 measures the TOTAL span per family (earliest to latest, spanDays spanMonths) and needs at least 2 children for a nonzero span. v359 measures the DISTRIBUTION of consecutive birth-pair distances (n-1 intervals from n children), outputting an interval histogram bucketed by month. Two children at the same distance produce a v308 span identical to two child pairs whose distances differ; v359 dissects the internal structure.
- Branch base: origin/develop b7e7e13 (S-04 merged wake-124, origin AND github identical, verified).

## AC

1. EXACTLY 2 NEW files: `src/lib/stats/birth-interval.ts` and `src/lib/stats/birth-interval.test.ts`. Changing other files is FORBIDDEN, touching the lockfile is FORBIDDEN.
2. PURE module: only type imports from ../genealogy/family-graph are allowed (consanguinity.ts pattern). Without I/O, without runtime Date (manual parsing following fertility-span.ts may use Date.UTC for the serial), without random, deterministic, the output order follows the input family order.
3. Module API: `computeBirthIntervals(families: { familyId: string; childBirthDates: string[] }[]): BirthIntervalResult[]`. Output per family: { familyId: string, childCount: number, intervalCount: number, intervalsDays: number[], intervalsMonths: number[] }. The intervals are sorted asc following the sorted birth order; childCount < 2 yields intervalCount 0 and an empty array WITHOUT throwing.
4. Strict date parsing following fertility-span.ts: YYYY-MM-DD only, month 1-12, a day valid for the calendar including leap years; a violation throws an indexed Error with the birth-interval prefix. Interval in days = the rounded UTC serial difference (86400000). Interval in months = whole months following the spanWholeMonths pattern (anniversary reached), minimum 0.
5. Sorting: the dates per family are sorted asc by serial; stable against duplicate dates (a 0-day interval is valid, do not drop it). Families are sorted by familyId localeCompare (fertility-span pattern).
6. Aggregate helper: `summarizeIntervals(intervalsMonths: number[], bucketSizeMonths = 12): IntervalBucket[]` producing { bucketStart, bucketEnd (inclusive), count } only for non-empty buckets, sorted asc. A bucketSizeMonths that is not an integer >= 1: indexed Error. An argument holding a non-integer/negative/string: indexed Error.
7. Strict structure parsing (prefix birth-interval, v349 pattern): families not an array, family not an object, familyId not a string or empty, childBirthDates not an array, element not a string: THROWN Error, NOT silently filtered.
8. Vitest, at least 14 cases, covering: 3 children 18 and 24 months apart (2 intervals asc); 1 child and 0 children (empty intervals without throw); duplicate dates give a 0-day interval; shuffled input dates are re-sorted asc; an invalid date format throws; 31 Feb throws; a leap 29 Feb valid; whole-months anniversary (1 Mar to 1 Mar the next year = 12); the anniversary not yet reached (1 Mar to 28 Feb = 11); summarize with bucket 12 producing buckets 0-11 and 12-23; summarize with bucket size 6; bucketSize 0 and -1 and 2.5 throw; intervalsMonths holding a string throws; a wrong input structure (not an array, empty familyId) throws.
9. Gates: npx vitest run birth-interval (new file, all passing), npx vitest run src/lib/genealogy (baseline not regressed), npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, pure-core guard passing (prebuild), em dash 0 in both files.
10. Granular commits on branch `improve/stg-v359-birth-interval`, the first commit before minute 10, push origin after each commit. Self-merging into develop is FORBIDDEN, touching main/staging is FORBIDDEN, QA R1 by PM once the push is stable.

## Vision item

Stemmagraph family statistics pillar (series v308-v358, a derivative of the GOAL family demography statistics pipeline), inline with the VISION-stemmagraph family demographic gap. Does not touch Zertifico.
