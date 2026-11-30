# CONTRACT v310-STG-CHILD-MORTALITY-U5 PHASE I (19 Oct 2026, PM Ardi)

> Stemmagraph demography series, anchor magicsunday/webtrees-statistics ChildMortalityRepository.php (improver access 19 Oct, raw.githubusercontent). PM ANTI-DUP CLEAN 19 Oct: NONE childmortality variant in src and server, v310 NONE in GOAL_HISTORY. AC CORRECTION from the anchor: threshold 1826 days (5 x 365.25 floor), input is the BIRT plus DEAT pair only, deathDate before birthDate dropped, cohorts per birth CENTURY, buckets with a total below 5 dropped (MIN_COHORT_SIZE), rate as a percentage with 1 decimal plus a 4-decimal fraction as the second field, the rate is a lower bound (phase iii UI caveat).

## SCOPE: EXACTLY 2 NEW files, add-only

1. src/lib/stats/child-mortality.ts, pure module without I/O:
   - export interface ChildMortalityMember { birthDate: string, deathDate: string | null, isAlive: boolean }
   - export interface ChildMortalityCohort { cohort: string, cohortSize: number, deathsUnder5: number, ratePercent: number, rateFraction: number }
   - export interface ChildMortalityResult { totalSampled: number, totalDeathsUnder5: number, overallRatePercent: number, overallRateFraction: number, cohorts: ChildMortalityCohort[] }
   - export function computeChildMortality(members: ChildMortalityMember[]): ChildMortalityResult
   - Sample = deceased members with birthDate AND deathDate parsed strictly as YYYY-MM-DD (v301 parser pattern, invalid dates THROWN). isAlive is NOT used as the anchor filter but stays in the interface for pattern uniformity; living members automatically leave the sample.
   - deathDate before birthDate: the member is dropped from the sample (anchor).
   - A death below the age threshold of 1826 days (Julian day floor, leap-safe) = deathsUnder5.
   - Cohorts per birth century (keys 1900s 1990s etc.), ordered chronologically ASC; cohort sample buckets below 5 do NOT enter the output (MIN_COHORT_SIZE 5).
   - rateFraction = deathsUnder5 / cohortSize, 4 decimals round half up; ratePercent = 1 decimal. overall uses the whole sample.
   - Fully deterministic, input order does not affect the result.
2. src/lib/stats/child-mortality.test.ts, vitest, min 12 explicit cases:
   empty input; one infant death; a death exactly at the 1826-day threshold (in) vs 1827 days (out); 29 Feb leap threshold; living members leave the sample; deceased without deathDate leaves the sample; deathDate before birthDate dropped; invalid date rejected; century cohorts separated and ordered; a cohort below 5 samples dropped; rateFraction 4 decimals for the 2/8 and 1/3 cases; determinism across two calls; overall consistent with the cohorts.

## PROHIBITIONS
Without touching: existing stats modules (age-at-death, survival-curve, living-stats, etc.), family-graph, schema, server, UI adapter, StatsSidebar, i18n, lockfile. Phase ii route wiring plus phase iii StatsSidebar (with the lower-bound caveat in the UI copy) follow once phase i is merged. Self-merge into develop is FORBIDDEN. Committing to main or staging is FORBIDDEN. 0 em dash in the diff.

## GATES (mirror v301 v304)
npm ci; npm run build rc 0 BEFORE vitest; dedicated 12/12 green; regression npx vitest run src/lib/genealogy green, baseline 2106 (serial rerun when load-flaky); npx tsc --noEmit rc 0; npx eslint on the 2 delta files rc 0; scope EXACTLY 2 new files plus the contract. Early commit at minute 5 to 10, push after each commit.

## EXECUTION
Branch improve/stg-v310-child-mortality-u5 from origin/develop 71d1758 (prepared by PM). SERIAL DISPATCH after the verdict of the queue item ahead of it, to avoid a working-tree clash with the same executor.
