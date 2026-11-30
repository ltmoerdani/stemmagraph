# CONTRACT V347-STG-DIVORCES-BY-CENTURY PHASE I (2026-10-22, PM Ardi)

Repo: /home/zeroclaw/projects/stemmagraph. Work branch: improve/stg-v347-divorces-by-century (FROM origin/develop ffe4996). Base: ffe4996.

## Anchor (first-hand verified)
- webtrees Statistic.php getDivorcesByCentury() lines 913 to 916: delegates to DivorceRepository::divorcesByCentury(), return array<int,int> century => count (Family tab, divorce distribution per century).
- Directly symmetric to v346 weddings-by-century (merged ffe4996, eventsByCentury MARR): v347 uses the family divorce event. A DIFFERENT EVENT and a DIFFERENT UNIT from divorces-by-month v341 (month, per personId).
- Anti-Duplicate Check CLEAN first-hand: git grep divorcesByCentury / divorces-by-century returns NONE on origin/develop, NONE in GOAL_HISTORY and drafts.

## Deliverable: PURE module src/lib/stats/divorces-by-century.ts + vitest test

Full mirror of the already merged v346 weddings-by-century pattern:

1. Input: computeDivorcesByCentury(records), one entry PER FAMILY:
   { familyId: string; divorceDate: string | null }
2. divorceDate null = family without a verified divorce date: VALID, goes into the undated counter, NOT an error.
3. Century = floor(year / 100) * 100, string label '1500', '1600', etc.
4. Output:
   - centuries: array { century: string, count: number } sorted ASC numeric, only centuries with count >= 1;
   - total: the sum of count across all centuries;
   - undated: the number of null divorceDate.
5. Strict parser with index, pattern v339/v344/v346, prefix 'divorces-by-century'. MANDATORY to throw an indexed Error (not a silent filter): records not an array; entry not an object; familyId not a string; familyId empty string; divorceDate wrong type (not a string and not null); format not YYYY-MM-DD; month outside 1 to 12 including 00 and 13; calendar-invalid date (31 Feb, 31 April, etc.); 29 Feb in a non-leap year.
6. Duplicate familyId is NOT deduped: every entry is still counted (consistent with v344 v346).
7. Deterministic: accumulate count per century in a Map, then sort ASC numeric. Input order does not affect the output contents. NONE randomness, NONE system clock, NONE I/O on the data path.
8. PURE: FORBIDDEN to import server/, prisma, fetch, fs, path. A pure transformation of an array into numbers. PURE CORE: NONE commercial code.

## vitest test: at least 15 cases, must cover
- Basic multi-century distribution, ASC order.
- Shuffled input order, identical output.
- Single century; empty input (centuries [], total 0, undated 0)
- All null (undated only)
- A mix of dated and undated.
- Duplicate familyId still counted twice.
- Five forms of indexed throw (records not an array, entry not an object, empty familyId, divorceDate wrong type, wrong format).
- Month 00 and 13 throw.
- 29 Feb leap VALID, 29 Feb non-leap throw.
- Calendar-invalid date throw (31 Feb, 31 April).
- 4-digit year boundary (0001 falls in century 0 with label '0', 9999 falls in century 9900).

## QA Gates (all must be rc 0 / pass)
- npm ci rc 0.
- Dedicated vitest src/lib/stats/divorces-by-century.test.ts fully passes.
- npm run build rc 0. npx tsc --noEmit rc 0.
- npx eslint on both files rc 0. Em dash 0 across all files.
- Scope EXACTLY 3 files vs ffe4996: this contract + module + test. Lockfile NONE changed.

## Mandatory Process
- Work on branch improve/stg-v347-divorces-by-century (the contract is already committed as the first commit).
- Granular commits: commit the module, commit the test (or a reasonable merge), push to origin on the same branch.
- FORBIDDEN to merge into develop, FORBIDDEN to merge other branches, FORBIDDEN to touch main, staging, or develop. The merge is done by PM after QA.
- Final report: repo, list of changed files, gates output, branch name, commit tip.
