# CONTRACT v328-STG-SURVIVAL-COHORT-CENTURY PHASE I (2026-10-21)

## Anchor
- wt_statistic.php / LifeSpanRepository.php line 856: survival curve per birth-century cohort (webtrees-statistics, Life span tab).
- Cohort methodology reference: Human Mortality Database (mortality.org) cohort lx tables; the honest verification status is recorded in the BOARD Log wake-89.

## Anti-dup (PM first-hand verification 21 Oct)
- The existing survival-curve.ts: cohorts per DECADE (key "1970s", default) or a single cohort "all" (cohortDecade false). NO century cohorts.
- GOAL_HISTORY: NO v328. Grep survival-cohort: NONE in src and server.

## Scope (ADD-ONLY, EXACTLY 2 NEW files)
1. src/lib/stats/survival-cohort-century.ts
2. src/lib/stats/survival-cohort-century.test.ts
Plus this contract file (already on the branch). Touching any existing file is FORBIDDEN, including survival-curve.ts.

## Module specification
- Input interface: SurvivalCohortMember { birthDate: string; deathDate: string | null } (survival-curve.ts pattern).
- Birth-century cohort: keys "1800s", "1900s", etc. from floor(birthYear/100)*100. A negative BCE year is valid as a lower bound, the key stays consistent with floor.
- Age grid: 0,10,20,... multiples of 10 up to the cohort maximum age, ASC (survival-curve.ts pattern).
- Survival semantics: anniversary-aware whole years (v301/v307 pattern): died before age A = not surviving at A; alive, or died at or after age A = surviving at A. The right-censoring note is kept honestly in the doc comment.
- survivalFraction rounded to 2 decimals, cohortSize an integer. An empty cohort is ABSENT from the output. Cohort order ASC, age ASC.
- Strict YYYY-MM-DD parser, v301/v307 pattern: a wrong format or a calendar-invalid date (including leap years) THROWS Error, WITHOUT a silent filter. deathDate before birthDate is DROPPED from the cohort (v310 pattern).
- Purely deterministic: NO I/O, NO system clock, NO randomness.

## Tests (vitest, min 14 cases)
Must at minimum cover: empty input, a single cohort, two different century cohorts, century boundaries 1899 vs 1900 vs 2000, a death before birthDate dropped, a wrong format thrown, 2000-02-29 leap valid, 1900-02-29 thrown (not a leap year), living members counted as surviving at every grid point (censored), the anniversary boundary before the birthday, grid ASC, shuffled input order gives an identical result, 2-decimal rounding, an empty cohort ABSENT in the output.

## Gates (mirror v324 to v327)
- npm ci
- npx vitest run src/lib/stats/survival-cohort-century.test.ts: at least 14/14 passing
- npm run build: rc 0 (pure core guard prebuild)
- npx tsc --noEmit : rc 0
- npx eslint on both files: rc 0
- 0 em dash across the whole diff
- package.json and lockfile NOT changed
- Documented flaky baseline: living-stats-hardening.test.ts and upcoming-birthdays.test.ts can fail in a full parallel run and pass in isolation; NOT a regression of this task.

## Git process (MANDATORY)
1. Repo /home/zeroclaw/projects/stemmagraph: git fetch origin, then check out the existing branch improve/stg-v328-survival-cohort-century (do NOT create a new branch).
2. Sync: git merge origin/develop when develop has moved, resolve any conflict.
3. Do the 2 NEW files according to the specification.
4. Early commit at minute 5 to 10, granular commits, push origin after each commit.
5. Before finishing: git merge origin/develop once more, resolve, push.
6. MERGING INTO DEVELOP YOURSELF IS FORBIDDEN. Touching main or staging is FORBIDDEN. Final report: commit SHA, gates output verbatim, branch name.
