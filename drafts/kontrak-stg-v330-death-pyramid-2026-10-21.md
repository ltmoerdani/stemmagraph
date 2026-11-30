# Contract v330-STG-DEATH-PYRAMID phase i (LOCKED by PM wake-92, 21 Oct 2026)

## Anchor (verified first-hand by PM)
- wt_statistic.php lines 527 to 535: getDeathsByCenturyAgeBandSex(): PopulationPyramidPayload delegating to LifeSpanRepository::deathsByCenturyAgeBandSex(). Doc: age-at-death distribution split by sex, faceted by birth century, binned into 10-year age bands per sex, feeds the population-pyramid widget on the LifeSpan tab. The birth-century cohort matches getDeathAgeDistributionByCentury.

## Anti-dup (CLEAN, first-hand PM wake-92)
- grep pyramid and ageBandSex: NONE in src and server develop. NO v330 in GOAL_HISTORY and drafts. Substantively different from: age-at-death.ts v299 (decade bands without a sex split and cohort), avg-lifespan-sex-century.ts v322 (mean, NOT a distribution), survival curve (share alive, NOT deaths), mortality-anomalies (z-score).

## Pure module spec
- Files MANDATORY EXACTLY 2 NEW, add-only: src/lib/stats/death-pyramid.ts and src/lib/stats/death-pyramid.test.ts. Touching other files is FORBIDDEN, changing the lockfile is FORBIDDEN.
- Input: a list of people { birthDate, deathDate, sex }. EXACT dates only (ymd); a partial or non-EXACT shape is silently dropped. Strict parser: an input that is not an array throws Error, an element that is not an object throws Error, a missing date field throws Error, a sex other than F M U throws Error (strict parser pattern v308 to v329).
- Age: full integer years (anniversary) of deathDate minus birthDate. A negative age is dropped.
- Cohort: birth century floor(birthYear/100)*100, ascending.
- Bands: 10 years, label "n-m" (0-9, 10-19, etc.), ascending.
- Sex series: F and M separately per band per cohort. Sex U counts into excludedUnknownSex and does not enter the series.
- Guard: a band row whose total sample (F plus M) is below MIN_SAMPLES 10 is dropped per cohort (consistent with v322).
- Deterministic output: { cohorts: [ { century, bands: [ { band, female, male } ], excludedUnknownSex } ] } with cohorts and bands ascending. An empty input yields { cohorts: [] }.
- Purely deterministic, no I/O, no Date.now, no random.

## Tests
- vitest, min 14 cases: empty input, exact band, age exactly on the anniversary, negative age dropped, non-EXACT dropped, partial component dropped, sex U excluded, two independent F M series, century cohort, MIN_SAMPLES guard, an empty band row, throws for a non-array, throws for a non-object element, throws for an invalid sex, cohort and band order.

## Gates (mirror v324 to v329)
- npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, dedicated vitest fully passing, em dash 0 in the diff, lockfile NOT changed, scope exactly 2 NEW files.
- Self-merge into develop is FORBIDDEN. Report to PM once the push is done.
