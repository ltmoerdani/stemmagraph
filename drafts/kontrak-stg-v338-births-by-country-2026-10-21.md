# CONTRACT V338-STG-BIRTHS-BY-COUNTRY (PHASE I)

Date: 2026-10-21 (PM Ardi). Project: Stemmagraph.

BACKGROUND: the serial queue is empty after v337 merged as 8cf9b5d into develop. This candidate is a PM derivative of the Stemmagraph VISION (open-source genealogy statistics, webtrees anchor). Anchor: wt_statistic.php getBirthsByCountry line 414 (event tag BIRT). A direct counterpart of deaths-by-country v336-fix, which passed QA R2 (6459246, merged ba1e7b5). PM anti-dup first-hand 21 Oct: grep on origin/develop finds no births-by-country or birthsByCountry module in src/, clean.

SCOPE: EXACTLY 2 NEW files: src/lib/stats/births-by-country.ts and src/lib/stats/births-by-country.test.ts. Nothing else touched, lockfile NOT changed.

DESIGN (mirror of v336-fix, which passed QA R2, with the birth field swapped in):
- Input: an array of entries { birthDate?: { date?: string }, birthPlace?: string }.
- Strict parser, v332 v334 v336-fix pattern: a non-array input THROWS an indexed Error with the births-by-country prefix; a non-object entry THROWS; birthDate present but not an object THROWS; birthDate.date present but not a string THROWS; birthPlace present but not a string THROWS.
- Dated-only policy: an entry counts only when birthDate.date is a non-empty string after trim AND birthPlace is non-empty after trim; the rest is excludedNoPlace.
- Country = the LAST token after a comma in birthPlace, trimmed then lowercased; without a comma: the whole string.
- Output: { items: Array<{ label: string; count: number }>, totalDated: number, excludedNoPlace: number }; items carry only count > 0; ordered by count desc, tie label asc alphabetical (localeCompare on the lowercase label).
- Explicit typed interfaces, ZERO any (the eslint no-explicit-any rule MUST be clean).
- Purely deterministic: no I/O, no Date.now, no random.

VITEST TESTS, MINIMUM 15 CASES: multi-comma last token, no comma, lowercase, space trim, aggregate count and desc order with an alphabetical tie, exact totalDated and excludedNoPlace, empty input, throws for all five wrong shapes including a prefix check via regex, birthDate without date, empty date string, empty birthPlace string.

GATES: dedicated vitest passing; npm run build rc 0; npx tsc --noEmit rc 0; npx eslint rc 0 on both files; em dash 0; scope 2 files; granular commits pushed to origin after each; WIP commit at minute 10 at the latest; self-merge into develop is FORBIDDEN; touching main and staging is FORBIDDEN.

BRANCH: improve/stg-v338-births-by-country, created by PM from origin/develop 8cf9b5d; this contract is already committed and pushed on the branch. Do NOT create a new branch, check out the existing branch and pull origin.
