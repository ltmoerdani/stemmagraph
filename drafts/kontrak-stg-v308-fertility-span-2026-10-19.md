# CONTRACT v308-STG-FERTILITY-SPAN PHASE I (LOCKED by PM wake-63, 19 Oct 2026)

> Stemmagraph demography series, family series of the webtrees-statistics Family tab (candidate anchor validated by PM wake-62, README Family tab accessed 19 Oct). Measures the fertility span per family: the distance between the first and the last child birth. PM ANTI-DUP clean 19 Oct: NONE 'fertility' in src and server, v308 NONE in GOAL_HISTORY.

## SCOPE: EXACTLY 2 NEW files

1. `src/lib/stats/fertility-span.ts` (pure, no I/O, no DB/schema imports)
2. `src/lib/stats/fertility-span.test.ts` (vitest, min 12 cases)

## API computeFertilitySpan(input)

- Input `FertilitySpanInput`: `{ familyId: string, childBirthDates: string[] }`, abstract, v297 v300 pattern. Strict YYYY-MM-DD parser, throws on an invalid date (v301 pattern). Duplicate dates are left as-is (abstract input, no dedup, stated explicitly).
- Output `FertilitySpanResult`: `{ familyId: string, childCount: number, spanDays: number, spanMonths: number }`
  - `spanDays` = absolute day difference between the minimum and the maximum birth date (Julian day, v301 pattern).
  - `spanMonths` = whole calendar-aware months between the two (anniversary-aware, v301 age pattern; leftover days below 1 month are not rounded up).
  - `childCount < 2` = spanDays 0 and spanMonths 0, the family STILL enters the output (v297 real-data rule: only families with input enter, no synthetic bucket).
- Pure and deterministic function: the input order of dates does NOT affect the result (internal sort), two calls identical.
- MANDATORY test cases (min 12): empty input; one child (span 0); two children with the same date (span 0); two normal children; 2/3 month boundary cases; leap 29 Feb; unsorted input = identical result to sorted; invalid date rejected; wrong format (YYYY/MM/DD) rejected; duplicate dates; a range crossing years (spanMonths exact); determinism across two calls; familyId preserved as-is in the output.

## PROHIBITIONS

- Do NOT touch: buildFamilyUnits, existing stats modules (children-per-family, age-at-death, living-stats, oldest-living, survival-curve, etc.), family-graph, schema/prisma, server/index.ts, StatsSidebar, lockfile, i18n. All of that is a later phase.
- Self-merge is FORBIDDEN. Committing to main or staging is FORBIDDEN.
- 0 em dash in the diff. Em dash is forbidden in all commit and report text.

## GATES (mirror v301 v304)

- npm run build rc 0 BEFORE vitest (the pure core guard prebuild runs too).
- Dedicated: every case of the new test file green.
- Regression: npx vitest run src/lib/genealogy green (baseline 2106).
- npx tsc --noEmit rc 0. npx eslint on the 2 delta files rc 0.
- Scope: git diff origin/develop...HEAD EXACTLY 2 new files + this contract file.

## EXECUTION

- Branch improve/stg-v308-fertility-span from origin/develop (tip 71d1758). SERIAL DISPATCH after the v307 verdict or salvage, to avoid a working-tree clash with the same executor.
