# GOAL Contract v352-STG-BIRTHS-BY-DECADE Phase I

- Project: Stemmagraph (T0d statistics). Priority #2. Base: origin/develop c85d6b5.
- Official anchor: wt_statistic.php getBirthsByDecade line 497 delegating to LifeSpanRepository::birthsByDecade, and getCumulativeBirthsByDecade line 509 delegating to cumulativeBirthsByDecade. Official semantics: births grouped per decade, leading and trailing zero-decades are TRIMMED, inner zero-decades are KEPT so historical gaps stay visible, keys are the integer start of the decade (example 1900). Cumulative = running sum over the decade series inside the visible window.
- Anti-Duplicate Check: grep birthsByDecade birth-decade cumulative returns NONE in src server GOAL_HISTORY; births-by-century (per century) and age-at-death (age) differ in substance. CLEAN.
- Scope: EXACTLY 2 NEW files in src/lib/stats/: births-by-decade.ts + births-by-decade.test.ts. FORBIDDEN to touch other files, the lockfile, the server.
- Module API (pure, deterministic, without any):
  - computeBirthsByDecade(entries: unknown): BirthsByDecadeResult
  - computeCumulativeBirthsByDecade(entries: unknown): CumulativeBirthsByDecadeResult
  - input: an array of indexed entries; each entry must be an object with a birthDate string in valid YYYY-MM-DD format; the strict parser THROWS an Error (message prefix births-by-decade:) for: input not an array, entry not an object with an index, birthDate not a string, wrong date format (including 1900-02-29 invalid and 2000-02-29 valid, deterministic UTC Date.UTC).
  - BirthsByDecadeResult: { series: Array<{ decade: number, count: number }> } decade integer multiple of 10 ASC.
  - Trim leading/trailing decades with count 0; inner decades with value 0 are kept; an empty array produces an empty series.
  - CumulativeBirthsByDecadeResult: { series: Array<{ decade: number, cumulative: number }> } running over the same trimmed series.
- Test: vitest at least 16 cases: empty, one decade, two decades ASC, trimming leading, trimming trailing, inner zero kept, boundary 1899/1900 and 1999/2000, each kind of wrong format throwing, invalid date throwing, 29 Feb leap, cumulative monotonic increase, cumulative from a shuffled input order stays identical (deterministic against input order), trim idempotent.
- Gates: npm ci, npx vitest run on the new file (fully passes), npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, em dash 0 in the diff, the genealogy baseline must not drop.
- Process: early commit at minute 5 to 10, push origin branch improve/stg-v352-births-by-decade. FORBIDDEN to merge into develop yourself (v318-v320 v336 v338 violations recorded). FORBIDDEN to touch main and staging. Report: repo, changed files, gates result, branch name.
