# CONTRACT V371-STG-AVERAGE-FAMILY-SIZE-BY-CENTURY PHASE I (2026-10-23, PM Ardi)

Repo: /home/zeroclaw/projects/stemmagraph. Work branch: improve/stg-v371-avg-family-size-century (FROM origin/develop 5947469). Base: 5947469.

## Anchor (first-hand verified wake-130)
- webtrees wt_statistic.php getAverageFamilySizeByCentury() lines 996 to 998: delegates to ChildrenRepository::averageFamilySizeByCentury(), return LineChartPayload (Family tab, average number of children per family per century).
- Century bucketing pattern floor(year/100)*100 with string labels equivalent to v347/v352; the average is rounded to 2 decimals, pattern v328/v370.
- DIFFERENT from the existing modules: family-size-stats v270 (bucket distribution 0/1-2/3-4/5+, without century), family-size-stacked-by-decade v369 (stack per DECADE, size segments), children-per-family (global average without a time axis). v371 = average children per MARRIAGE century, one number per century.
- Anti-Duplicate Check CLEAN first-hand wake-130: git grep average-family-size and averageFamilySizeByCentury NONE on origin/develop, NONE in GOAL_HISTORY and drafts.

## Deliverable: PURE module src/lib/stats/average-family-size-by-century.ts + vitest test

1. Input: computeAverageFamilySizeByCentury(records), one entry PER FAMILY:
   { familyId: string; marriageDate: string | null; childIds: string[] }
2. marriageDate null = family without a verified marriage date: VALID, goes into the undated counter, does NOT enter the century cohort.
3. A family without children (empty childIds) STILL enters the denominator of its marriage century (the average is affected by zero; consistent with childless families v369 sitting inside the size statistic denominator).
4. Century = NOT decade: marriage century floor(year / 100) * 100, string label '1800', '1900', etc.
5. Output:
   - centuries: array { century: string, families: number, totalChildren: number, average: number } sorted ASC numeric, only centuries with families >= 1;
   - average = totalChildren / families rounded to 2 decimals (pattern v370);
   - totalFamilies: the families sum across all centuries (excluding undated);
   - totalChildren: the children sum across all dated families;
   - undated: the number of null marriageDate.
6. Strict parser with index pattern v347/v370, prefix 'average-family-size-by-century'. MANDATORY to throw an indexed Error: records not an array; entry not an object; familyId not a string; familyId empty string; marriageDate wrong type (not a string and not null); marriageDate format not YYYY-MM-DD; month 00 or 13; calendar-invalid date; 29 Feb in a non-leap year; childIds not an array; childIds element not a string.
7. Duplicate familyId is NOT deduped: every entry is still counted (consistent with v344 v346 v347).
8. Deterministic: accumulate families and children per century in a Map, sort ASC numeric. Input order does not affect the output. NONE randomness, NONE Date, NONE I/O on the data path.
9. PURE: FORBIDDEN to import server/, prisma, fetch, fs, path. A pure transformation. PURE CORE: NONE commercial code.

## vitest test: at least 16 cases, must cover
- Basic multi century distribution ASC, correct average (for example 2 families with 3 and 5 children = 4; 1 family with 1 of 3 children = 0.33).
- Shuffled input order, identical output.
- Single century; empty input (all 0, undated 0).
- All marriageDate null (undated only).
- A mix of dated and undated.
- Childless family (childIds []) enters the denominator, the average drops.
- Duplicate familyId still counted twice.
- Century boundary 1900 and 1999 fall in '1900', 2000 moves to '2000'.
- 4-digit year boundary (0001 century 0 label '0', 9999 century 9900).
- Throw: records not an array, entry not an object, empty familyId, marriageDate wrong type, marriageDate wrong format, month 00 and 13, 31 Feb, 29 Feb non-leap, childIds not an array, childIds element not a string.

## QA Gates (all must be rc 0 / pass)
- npm ci rc 0.
- Dedicated vitest src/lib/stats/average-family-size-by-century.test.ts fully passes.
- npm run build rc 0. npx tsc --noEmit rc 0.
- npx eslint on both files rc 0. Em dash 0 across all files.
- Scope EXACTLY 3 files vs 5947469: this contract + module + test. Lockfile NONE changed.

## Mandatory Process
- Work on branch improve/stg-v371-avg-family-size-century (this contract is the first commit).
- Granular commits: commit the module, commit the test (or a reasonable merge). Push origin IMMEDIATELY after each commit (push per commit, pattern v364).
- Before finishing: git fetch origin && git merge origin/develop into the branch, resolve conflicts if any, push.
- FORBIDDEN to merge into develop, main, or staging. The merge is done by PM after QA.
- Final report: repo, list of changed files, gates output, branch name, commit tip.
