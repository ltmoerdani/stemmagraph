# CONTRACT V370-STG-DIVORCE-RATE-BY-MARRIAGE-COHORT PHASE I (2026-10-23, PM Ardi)

Repo: /home/zeroclaw/projects/stemmagraph. Work branch: improve/stg-v370-divorce-rate-cohort (FROM origin/develop 3c5d6f2). Base: 3c5d6f2.

## Anchor (first-hand verified wake-130)
- webtrees wt_statistic.php getDivorceRateByMarriageCohort() lines 950 to 952: delegates to DivorceRepository::divorceRateByMarriageCohort(), return array<int, float> (Family tab, divorce rate per marriage cohort).
- Methodology context from Sena evidence wake-129 (notes/2026-10-23-wake129-evidence-stg-v370-divorce-cohort.md): ONS cohort first-hand, MARR cohort denominator, rate unit per cohort; the Eurostat crude rate is only a sanity check, a different unit.
- Symmetric to v347 divorces-by-century (the family divorce event) and to the decade bucketing pattern v352/v369 floor(year/10)*10.
- A DIFFERENT UNIT from the existing modules: v347 absolute count per century, v355 age-at-divorce age at divorce, v328 survival-cohort-century a BIRTH century cohort.
- Anti-Duplicate Check CLEAN first-hand wake-130: git grep divorce-rate-by-marriage-cohort and divorceRateByMarriageCohort NONE on origin/develop, NONE in GOAL_HISTORY and drafts.

## Deliverable: PURE module src/lib/stats/divorce-rate-by-marriage-cohort.ts + vitest test

1. Input: computeDivorceRateByMarriageCohort(records), one entry PER FAMILY:
   { familyId: string; marriageDate: string | null; divorceDate: string | null }
2. marriageDate null = family without a verified marriage date: VALID, goes into the undated counter, NOT an error, does NOT enter the cohort denominator.
3. divorceDate null in a family with a marriage date = a surviving family: enters the denominator (married), not the numerator (divorced).
4. Cohort = marriage decade, floor(year / 10) * 10, string label '1950', '1960', etc.
5. Output:
   - cohorts: array { cohort: string, married: number, divorced: number, rate: number } sorted ASC numeric, only cohorts with married >= 1;
   - rate = divorced / married rounded to 2 decimals (survivalFraction pattern v328);
   - totalMarried: the married sum across all cohorts;
   - totalDivorced: the divorced sum across all cohorts;
   - undated: the number of null marriageDate.
6. divorceDate WITHOUT marriageDate in the same entry: throw an indexed Error (a divorce without a marriage is not valid for the cohort).
7. divorceDate before marriageDate: throw an indexed Error (chronological consistency; here the two dates are compared within one entry).
8. Strict parser with index pattern v339/v344/v346/v347, prefix 'divorce-rate-by-marriage-cohort'. MANDATORY to throw an indexed Error (not a silent filter): records not an array; entry not an object; familyId not a string; familyId empty string; marriageDate wrong type (not a string and not null); divorceDate wrong type; format not YYYY-MM-DD; month outside 1 to 12 including 00 and 13; calendar-invalid date (31 Feb, 31 April, etc.); 29 Feb in a non-leap year (for both dates).
9. Duplicate familyId is NOT deduped: every entry is still counted (consistent with v344 v346 v347).
10. Deterministic: accumulate married and divorced per cohort in a Map, then sort ASC numeric. Input order does not affect the output contents. NONE randomness, NONE system clock, NONE I/O on the data path.
11. PURE: FORBIDDEN to import server/, prisma, fetch, fs, path. A pure transformation of an array into numbers. PURE CORE: NONE commercial code billing/premium/paywall/subscription.

## vitest test: at least 16 cases, must cover
- Basic multi cohort decade distribution, ASC order.
- Shuffled input order, identical output.
- Single cohort; empty input (cohorts [], totalMarried 0, totalDivorced 0, undated 0).
- All marriageDate null (undated only).
- A mix of dated, undated, and surviving (null divorceDate enters the denominator).
- Duplicate familyId still counted twice.
- Correct rate: 1 of 4 = 0.25; 1 of 3 = 0.33 (2 decimal rounding).
- A cohort with rate 0 and a cohort with rate 1.
- divorceDate without marriageDate throws.
- divorceDate before marriageDate throws.
- Indexed throw: records not an array, entry not an object, empty familyId, marriageDate wrong type, marriageDate wrong format, divorceDate wrong type, divorceDate wrong format.
- Month 00 and 13 throw (both dates).
- 29 Feb leap VALID, 29 Feb non-leap throw.
- Calendar-invalid date throw (31 Feb, 31 April).
- Decade boundary: 1900 and 1909 fall in '1900', 1910 moves to '1910'.
- 4-digit year boundary (0001 falls in decade 0 label '0', 9999 falls in decade 9990).

## QA Gates (all must be rc 0 / pass)
- npm ci rc 0.
- Dedicated vitest src/lib/stats/divorce-rate-by-marriage-cohort.test.ts fully passes.
- npm run build rc 0. npx tsc --noEmit rc 0.
- npx eslint on both files rc 0. Em dash 0 across all files.
- Scope EXACTLY 3 files vs 3c5d6f2: this contract + module + test. Lockfile NONE changed.

## Mandatory Process
- Work on branch improve/stg-v370-divorce-rate-cohort (this contract is the first commit).
- Granular commits: commit the module, commit the test (or a reasonable merge). Push to origin IMMEDIATELY after each commit (push per commit, pattern v364).
- Before finishing: git merge develop into the branch, resolve conflicts if any, push.
- FORBIDDEN to merge into develop, FORBIDDEN to merge other branches, FORBIDDEN to touch main, staging, or develop. The merge is done by PM after QA.
- Final report: repo, list of changed files, gates output, branch name, commit tip.
