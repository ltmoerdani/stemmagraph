# CONTRACT V336-FIX-STG-DEATHS-BY-COUNTRY (QA REPAIR)

Date: 2026-10-21 (PM Ardi). Project: Stemmagraph.

BACKGROUND: v336 phase i merged as ed43812 BUT the PM QA R1 FAILED on substance: the module is 43 lines and the test 2 cases, far below the queue standard (compare v332 with 116 lines and 18 cases, v333 with 119 lines and 17 cases), the parser is not strict, the country uses the whole deathPlace instead of the last comma-separated token, eslint reports no-explicit-any at line 3. The fix = a full rewrite of the 2 files on a new branch.

SCOPE: EXACTLY 2 rewritten files: src/lib/stats/deaths-by-country.ts and src/lib/stats/deaths-by-country.test.ts. Nothing else touched, lockfile NOT changed.

DESIGN:
- Input: an array of entries { deathDate?: { date?: string }, deathPlace?: string }.
- Strict parser, v332 v334 pattern: a non-array input THROWS an indexed Error with the deaths-by-country prefix; a non-object entry THROWS; deathDate present but not an object THROWS; deathDate.date present but not a string THROWS; deathPlace present but not a string THROWS.
- Dated-only policy: an entry counts only when deathDate.date is a non-empty string after trim AND deathPlace is non-empty after trim; the rest is excludedNoPlace.
- Country = the LAST token after a comma in deathPlace, trimmed then lowercased; without a comma: the whole string.
- Output: { items: Array<{ label; count }>, totalDated, excludedNoPlace }; items carry only count > 0; ordered by count desc with an alphabetical label tie-break.
- Explicit typed interfaces, ZERO any (the eslint no-explicit-any rule MUST be clean).
- Purely deterministic: no I/O, no Date.now, no random.

VITEST TESTS, MINIMUM 15 CASES: multi-comma last token, no comma, lowercase, space trim, aggregate count and desc order with an alphabetical tie, exact totalDated and excludedNoPlace, empty input, throws for every wrong shape, deathDate without date, empty date string, empty deathPlace string.

GATES: dedicated vitest passing; npm run build rc 0; npx tsc --noEmit rc 0; npx eslint rc 0 on both files; em dash 0; scope 2 files; granular commits pushed to origin after each one; WIP commit at minute 5 to 10; self-merge into develop is FORBIDDEN; touching main, staging is FORBIDDEN.

Existing branch: improve/stg-v336-fix-deaths-by-country on origin, based on ed43812. Do NOT create a new branch.
