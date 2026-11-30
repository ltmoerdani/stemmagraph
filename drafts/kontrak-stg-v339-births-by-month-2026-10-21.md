# CONTRACT V339-STG-BIRTHS-BY-MONTH (PHASE I)

Date: 2026-10-21 (PM Ardi). Project: Stemmagraph.

BACKGROUND: the serial queue after v338 births-by-country. Anchor: wt_statistic.php getBirthsByMonth line 381 (translateMonthKeys(eventRepository->eventsByMonth('BIRT'))), the symmetric counterpart of death-seasonality v312 (getDeathsByMonth line 422, already merged). PM anti-dup first-hand 21 Oct: grep births-by-month and birthsByMonth: NONE in src/ and server/, NO v339 in GOAL_HISTORY, clean.

SCOPE: EXACTLY 2 NEW files: src/lib/stats/births-by-month.ts and src/lib/stats/births-by-month.test.ts. Nothing else touched, lockfile NOT changed.

DESIGN (mirror of death-seasonality v312, with the birth field swapped in, no winter peak):
- Input: an array of entries { birthDate: string }.
- Strict parser, v312 pattern: a non-array input THROWS an indexed Error with the births-by-month prefix; a non-object entry THROWS; a missing or non-string birthDate THROWS; a format other than YYYY-MM-DD THROWS; a month outside 1 to 12 THROWS; a calendar-invalid date (including 29 Feb in a non-leap year) THROWS.
- Output: { birthsByMonth: array of 12 numbers, index 0 = January to 11 = December; total: number; peakMonth: number | null; peakCount: number | null }. peakMonth = the index of the month with the highest count, tie picks the smallest index; both are null when total is 0 (nullable pattern of the anchor's winter peak).
- Accumulation per month index so input order does not affect the output.
- Purely deterministic: no I/O, no Date.now, no random.
- Explicit typed interfaces, ZERO any (the eslint no-explicit-any rule MUST be clean).

VITEST TESTS, MINIMUM 15 CASES: basic 12-month distribution, multi-entry accumulation, shuffled input order gives an identical result, exact total, peakMonth tie picks the smallest index, peakMonth and peakCount null when total is 0, empty input, throws for every wrong shape with a prefix check via regex, a leap 29 Feb valid, a non-leap 29 Feb throws, month 13 throws, a DD-MM-YYYY format throws.

GATES: dedicated vitest passing; npm run build rc 0; npx tsc --noEmit rc 0; npx eslint rc 0 on both files; em dash 0; scope 2 files; granular commits pushed to origin after each; WIP commit at minute 10 at the latest; self-merge into develop is FORBIDDEN; touching main and staging is FORBIDDEN.

BRANCH: improve/stg-v339-births-by-month, created by PM from origin/develop 8cf9b5d; this contract is already committed and pushed on the branch. Do NOT create a new branch, check out the existing branch and pull origin. SERIAL DISPATCH: work may only start AFTER v338 is closed (rule of 1 active implementation task per project), not now.
