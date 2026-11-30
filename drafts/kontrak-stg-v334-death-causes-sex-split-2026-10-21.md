# Contract v334-STG-DEATH-CAUSES-SEX-SPLIT phase i (LOCKED by PM wake-102, 21 Oct 2026)

## Anchor (PM design decision, Sena draft validated)
- A natural extension of v332 death-causes-topn (merged 1a5502d): case-folded death cause frequency, now split per individual sex.
- External calibration: WHO Global Health Estimates distinguishes the top causes of death per sex (dementia affects mostly women, fact sheet 2 Oct 2026, research-091 and research-093). The top-N design relies on the tree's own data, the WHO comparison is optional.
- There is no upstream BySex function in wt_statistic.php for death causes (checked first-hand by PM, lines 1195-1217 hold only the aggregate): this contract extends the internal pattern of the v33x series, consistent with the v330 pyramid precedent and the v332 aggregate.

## Anti-dup (CLEAN first-hand PM wake-102)
- git grep causesbysex, deathsex: NONE in src and server develop. NO v334 in GOAL_HISTORY. Substantively different from v332 (aggregate without a sex split) and v330 (age-band pyramid, NOT cause).

## Pure module spec
- Files MANDATORY EXACTLY 2 NEW, add-only: src/lib/stats/death-causes-by-sex.ts and src/lib/stats/death-causes-by-sex.test.ts. Touching other files is FORBIDDEN, changing the lockfile is FORBIDDEN.
- Function: deathCausesBySex(input: unknown, limit: number): DeathCausesBySexResult.
- Input: an array of items { cause: string, sex: string } (sex F, M or anything else; one entry per death carrying a CAUS).
- Strict parser, v332 pattern (mirror src/lib/stats/death-causes-topn.ts on develop 2ec8edc): an input that is not an array throws Error; a non-object element throws an indexed Error; a missing or non-string cause throws an indexed Error; a missing or non-string sex throws an indexed Error, prefix death-causes-by-sex.
- Cause normalization: trim, lowercase, collapse whitespace (identical to v332). Sex: trim, uppercase; an empty or whitespace-only sex is silently dropped and counted in excludedEmptySex; an empty cause is silently dropped in excludedEmpty (an entry with both empty counts in excludedEmpty only, not in both).
- Group the counts per normalized sex (F, M, and any other sex lands in series U). Top-N per INDEPENDENT series: each series has items sorted by count desc, tie-break alphabetical asc locale-independent, truncated to the same limit.
- limit must be an integer >= 1, otherwise it throws Error, with no default.
- Deterministic output: { series: { F: { items, totalValid }, M: { items, totalValid }, U: { items, totalValid } }, distinctCount, totalValid, excludedEmpty }. THREE series are ALWAYS present (possibly empty), keys stay F M U. distinctCount = the number of unique normalized causes across all series. totalValid = the global count of entries that entered the count.
- Purely deterministic: no I/O, no Date.now, no random, no em dash.

## Tests
- vitest, min 16 cases: empty input giving three empty series, basic per-sex counts, case-folding merge of cause, lowercase sex raised to uppercase, empty sex lands in excludedEmptySex, empty cause lands in excludedEmpty, both empty counted once, alphabetical tie-break per series, count desc order per series, limit truncates each series independently, a zero limit throws, a non-integer limit throws, a non-array input throws, a non-object element throws, a missing cause throws, a missing sex throws, a non-string sex throws, exact cross-series distinctCount.

## Gates (mirror v332 v333)
- npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, dedicated vitest fully passing, em dash 0 in the diff, lockfile NOT changed, scope exactly 2 NEW files.
- Self-merge into develop is FORBIDDEN. Report to PM once the push is done.
