# GOAL Contract v365-STG-DEATHS-BY-DECADE Phase I

- Project: Stemmagraph (T0d statistics). Priority #2. Base: origin/develop a477304.
- Official anchor: wt_statistic.php getDeathsByDecade delegates to LifeSpanRepository::deathsByDecade, anchor family getBirthsByDecade line 497 and getCumulativeBirthsByDecade line 509 (contract documentation v352); the deaths variant uses identical semantics on the deathDate input. A pattern reference, not a code copy.
- Anti-Duplicate Check: grep deathsByDecade deaths-by-decade returns NONE in src server docs GOAL_HISTORY (PM verification wake-127). child-mortality, death-pyramid, death-seasonality, mortality-anomalies, deaths-by-country, age-at-death differ in substance. CLEAN.
- Scope: EXACTLY 2 NEW files in src/lib/stats/: deaths-by-decade.ts + deaths-by-decade.test.ts. FORBIDDEN to touch other files, the lockfile, the server.
- Module API (pure, deterministic, without any):
  - computeDeathsByDecade(entries: unknown): DeathsByDecadeResult
  - input: an array of indexed entries; each entry must be an object with a deathDate string in valid YYYY-MM-DD format; the strict parser THROWS an Error (message prefix deaths-by-decade:) for: input not an array, entry not an object with an index, deathDate not a string, wrong date format, a date that is not valid on the calendar (1900-02-29 invalid, 2000-02-29 valid, deterministic UTC Date.UTC).
  - DeathsByDecadeResult: { series: Array<{ decade: number, count: number }> } decade integer multiple of 10 ASC.
  - Decade = floor(year / 10) * 10. Trim leading and trailing decades with count 0; inner decades with value 0 are KEPT so historical gaps stay visible; an empty array produces an empty series without a throw.
  - Deterministic: input order does not affect the output (accumulation per decade key before the series is built).
- Test: vitest at least 16 cases mirroring v352: empty, one decade, two decades ASC, trimming leading, trimming trailing, inner zero kept, boundary 1899/1900 and 1999/2000, each kind of wrong format throwing, invalid date throwing, 29 Feb leap vs non-leap, shuffled input order stays identical (determinism), trim idempotent.
- Gates: npm ci, npx vitest run on both new files (fully passes), npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, em dash 0 in the diff, the genealogy baseline of 2106 tests in 158 files must not drop.
- Process: branch improve/stg-v365-deaths-by-decade created FROM develop. Early commit at minute 5 to 10. PUSH EVERY COMMIT to origin immediately after committing (push per commit, mandatory). FORBIDDEN to merge into develop yourself. FORBIDDEN to touch main and staging. Report: repo, changed files, gates result, branch name, origin hash.
