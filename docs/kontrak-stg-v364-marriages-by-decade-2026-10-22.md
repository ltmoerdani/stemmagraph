# CONTRACT V364-STG-MARRIAGES-BY-DECADE PHASE I (2026-10-22, PM Ardi)

Repo: /home/zeroclaw/projects/stemmagraph. Work branch: improve/stg-v364-marriages-by-decade (FROM origin/develop a7e0ae9). Base: a7e0ae9.

## Anchor (series-verified pattern)
- A direct mirror of v346 weddings-by-century (merged ffe4996): EXACTLY THE SAME input, one entry per family { familyId, marriageDate: string | null }, decade bucket (floor(year/10)*10) instead of century. Anchor of the webtrees statistics series: marriage distribution per period.
- Anti-Duplicate Check CLEAN first-hand 22 Oct: git grep marriages-by-decade / marriagesByDecade / marriage-decade returns NONE on origin/develop (marriage-age, marriage-duration, marriage-months, weddings-by-century are all DIFFERENT functions).

## Deliverable: PURE module src/lib/stats/marriages-by-decade.ts + vitest test

1. Input: computeMarriagesByDecades(records), one entry PER FAMILY { familyId: string, marriageDate: string | null }.
2. marriageDate null = without a verified date: VALID, goes into the undated counter, NOT an error.
3. Decade = floor(year / 10) * 10, string label '1950s', '1970s', etc.
4. Output:
   - decades: array { decade: string, count: number } sorted ASC numeric on decadeStart, only decades with count >= 1 (pattern v328/v346);
   - total: the sum of count across all decades;
   - undated: the number of null marriageDate.
5. Strict parser with index pattern v339/v344/v346, prefix 'marriages-by-decade'. MANDATORY to throw an indexed Error (not a silent filter): records not an array; entry not an object; familyId not a string; familyId empty string; marriageDate wrong type (not a string and not null); format not YYYY-MM-DD; month outside 1 to 12 including 00 and 13; calendar-invalid date; 29 Feb in a non-leap year.
6. Duplicate familyId is NOT deduped: every entry is still counted (consistent with v344/v346).
7. Deterministic: accumulate count per decadeStart in a Map, then sort ASC numeric. Input order does not affect the output contents. NONE randomness, NONE system clock, NONE I/O on the data path.
8. PURE: FORBIDDEN to import server/, prisma, fetch, fs, path. A pure transformation of an array into numbers. PURE CORE: NONE commercial code.

## vitest test: at least 15 cases, must cover
- Basic multi-decade distribution sorted ASC.
- Shuffled input order, identical output.
- Single decade; empty input (decades [], total 0, undated 0).
- All null (decades [], total 0, undated N).
- Decade boundary: 1969 falls in 1960s, 1970 falls in 1970s.
- mixed null and dated.
- Parser throw: records not an array; entry not an object; familyId not a string; empty familyId; marriageDate wrong type; wrong format ('abc', '1970-1-1'); month 00 and 13; 30 Feb; 29 Feb non-leap; 29 Feb leap does NOT throw.
- Duplicate familyId still counted twice.
- total = the sum of count across decades.

## Gates (mirror of the v311 to v363 series)
- standalone vitest >= 15/15; regression npx vitest run src/lib/genealogy must stay green at 2106/2106; npm run build rc 0; npx tsc --noEmit rc 0; npx eslint rc 0 on both files; em dash 0 in the diff; scope EXACTLY 2 NEW files src/lib/stats/marriages-by-decade.ts and .test.ts, no other file touched; lockfile unchanged; installer npm ci pattern PROJECT.md.
- Granular commits (module first, test after); FORBIDDEN to merge by yourself; report repo + branch + hash.
