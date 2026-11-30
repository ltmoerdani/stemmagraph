# CONTRACT v307-STG-SURVIVAL-CURVE PHASE I (PM reconstruction wake-69, 19 Oct 2026)

Item: Stemmagraph demography series, survival curve of birth cohorts. Anchor magicsunday/webtrees-statistics, Life span tab (validated by PM wake-64 wake-65: README Life span tab fully mapped). The original contract vanished silently with dispatch wake-63 (pattern recorded in BOARD wake-67), reconstructed by PM from BOARD history and the research anchors, substance unchanged.

## SCOPE: EXACTLY 2 NEW files, add-only

1. `src/lib/stats/survival-curve.ts` pure module without I/O:
   - `export interface SurvivalMember { birthDate: string; deathDate: string | null }` (deathDate null = alive, v267 isAlive pattern)
   - `export interface SurvivalCohortResult { decade: string; cohortSize: number; survivorsAtAges: Array<{ age: number; aliveCount: number; survivalFraction: number }> }`
   - `export function computeSurvivalCurve(members: SurvivalMember[], opts?: { cohortDecade?: boolean }): SurvivalCohortResult[]`, default cohort grouping per birth DECADE (1970s key, v311 pattern)
   - Strict YYYY-MM-DD parser, v301 pattern: an invalid date or a wrong format THROWS Error; deathDate before birthDate is DROPPED (v310 pattern).
   - A person's age at age mark A = whole years anniversary-aware, v301 pattern (no birthday yet that year means no increment); died before A = not surviving; alive or died at/after age A = surviving at A.
   - Age grid 0 to 100 step 10 (11 points); survivalFraction = aliveCount / cohortSize with 2 decimals; living members count as surviving at every point (right-censored, honest methodology note in the comment).
   - Cohort size 0 does not enter the output; decades ordered chronologically ASC; age grid ASC; fully deterministic, input order does not affect the result.
2. `src/lib/stats/survival-curve.test.ts` vitest, min 12 explicit cases:
   empty input; one basic cohort; cohorts per decade correctly separated; died young is not surviving at a high age; alive counts as surviving at every point (censored); birthday boundary exactly at age A; deathDate before birthDate dropped; invalid date thrown; wrong format thrown; survivalFraction at age 0 = 1 and monotonic non-increasing; two identical calls (determinism); a single cohort with 1 member, fraction 1 or 0.

## PROHIBITIONS
Without touching: existing stats modules (oldest-living, living-stats, age-at-death, child-mortality, fertility-span, etc.), family-graph, schema, server, UI adapter, StatsSidebar, i18n, lockfile. Phase ii route wiring and phase iii UI follow once phase i is merged. Self-merge into develop is FORBIDDEN. Committing to main or staging is FORBIDDEN. 0 em dash in the diff.

## GATES (mirror v301 v304 v310)
npm ci; npm run build rc 0 BEFORE vitest; dedicated min 12/12 green; regression npx vitest run src/lib/genealogy green, baseline 2106; npx tsc --noEmit rc 0; npx eslint on the 2 delta files rc 0; scope EXACTLY 2 new files plus the contract. Early commit at minute 5 to 10, push after each commit.

## EXECUTION
Branch improve/stg-v307-survival-curve, base origin/develop b43caba (prepared by PM); the contract commit is already on the branch.
