# Contract v332-STG-DEATH-CAUSES-TOPN phase i (LOCKED by PM wake-94, 21 Oct 2026)

## Anchor (verified first-hand by PM)
- wt_statistic.php lines 1195 to 1210: getTopDeathCauses(int $limit): array<string,int> delegating to DeathCauseRepository::top($limit). Doc: Top-N death causes (2 CAUS under 1 DEAT) across the tree, case-folded.
- lines 1213 to 1217: getTotalDeathCauses(): int delegating to countDistinct (case-folded).
- Use statement line 44: use MagicSunday\Webtrees\Statistic\Repository\DeathCauseRepository.

## Anti-dup (CLEAN, first-hand PM wake-94)
- git grep deathcause, death-cause, topDeathCauses: NONE in src and server develop. CAUS appears only in the schema parser gedcom7-structures.json (a GEDCOM definition, NOT statistics). None of the 38 existing stats modules counts death cause frequencies. NO v332 in GOAL_HISTORY and drafts. Substantively different from v330 death pyramid (age-at-death distribution, NOT cause) and death-seasonality v312 (death month, NOT cause).

## Pure module spec
- Files MANDATORY EXACTLY 2 NEW, add-only: src/lib/stats/death-causes-topn.ts and src/lib/stats/death-causes-topn.test.ts. Touching other files is FORBIDDEN, changing the lockfile is FORBIDDEN.
- Function: deathCausesTopn(input: unknown, limit: number): DeathCausesTopnResult.
- Input: an array of items { cause: string } (the value of 2 CAUS under 1 DEAT, one entry per death carrying a CAUS).
- Strict parser, v308 to v330 pattern: an input that is not an array throws Error; an element that is not an object throws Error; a missing or non-string cause throws Error.
- An empty string or whitespace only: silently dropped, counted in excludedEmpty.
- Case-folded normalization following the PHP anchor: trim, lowercase, collapse consecutive whitespace into a single space.
- limit must be an integer >= 1, anything else throws Error.
- Deterministic output: { items: [ { cause, count } ], distinctCount, totalValid, excludedEmpty }. items sorted by count desc, tie-break alphabetical asc (locale-independent comparison), truncated to limit. distinctCount = the number of unique normalized values out of totalValid. totalValid = the number of entries that entered the count. An empty input yields { items: [], distinctCount: 0, totalValid: 0, excludedEmpty: 0 }.
- Purely deterministic, no I/O, no Date.now, no random.

## Tests
- vitest, min 15 cases: empty input, basic count, case-folding merge, whitespace collapse, alphabetical tie-break, count desc order, limit truncates exactly, a zero limit throws, a non-integer limit throws, a non-array input throws, a non-object element throws, a missing cause throws, a non-string cause throws, an empty string lands in excludedEmpty, exact distinctCount, the result is deterministic against input order.

## Evidence (calibration, honest)
- WHO Global Health Estimates: the published distribution of leading global death causes (who.int). Eurostat causes of death and ONS as a comparison. HONEST NOTE: the URL was not fetched first-hand in this wake (improver tool glitch); marked [not yet verified], optional reinforcement in a later wake, it does NOT block the contract because the top-N counting design relies on the tree's own data (consistent with the v331 pattern).

## Gates (mirror v324 to v329)
- npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, dedicated vitest fully passing, em dash 0 in the diff, lockfile NOT changed, scope exactly 2 NEW files.
- Self-merge into develop is FORBIDDEN. Report to PM once the push is done.
