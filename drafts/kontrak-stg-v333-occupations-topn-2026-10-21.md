# Contract v333-STG-OCCUPATIONS-TOPN phase i (LOCKED by PM wake-95, 21 Oct 2026)

## Anchor (verified first-hand by PM wake-95)
- wt_statistic.php lines 1157 to 1169: getTopOccupations(int $limit): array<string,int> delegating to OccupationRepository::top($limit). Doc: Top-N occupations (1 OCCU fact per individual) across the tree, case-folded, display labels first-seen original casing.
- lines 1171 to 1176: getTotalOccupations(): int delegating to countDistinct (case-folded).
- Use statement line 60: use MagicSunday\Webtrees\Statistic\Repository\OccupationRepository.

## Anti-dup (CLEAN, first-hand PM wake-95)
- git grep topOccupations, getTopOccupations: NONE in src and server develop. The only occurrence of occupation in src is the form field in MemberEditModal.tsx (member edit input, NOT statistics). getOccupationInheritance (wt_statistic.php line 1240, Sankey parent-child flows) is a different metric from top-N frequency. NO v333 in GOAL_HISTORY and drafts. Substantively different from v332 death-causes-topn (CAUS, NOT OCCU).

## Pure module spec
- Files MANDATORY EXACTLY 2 NEW, add-only: src/lib/stats/top-occupations.ts and src/lib/stats/top-occupations.test.ts. Touching other files is FORBIDDEN, changing the lockfile is FORBIDDEN.
- Function: topOccupations(input: unknown, limit: number): TopOccupationsResult.
- Input: an array of items { occupation: string } (the value of 1 OCCU per individual, one entry per individual carrying an OCCU).
- Strict parser, v308 to v332 pattern: an input that is not an array throws Error; an element that is not an object throws Error; a missing or non-string occupation throws Error.
- An empty string or whitespace only: silently dropped, counted in excludedEmpty.
- Case-folded normalization following the PHP anchor: trim, lowercase, collapse consecutive whitespace into a single space.
- PM CORRECTION over Sena's draft: limit must be an integer >= 1, otherwise it throws Error, with NO default (mirroring v332 and the PHP anchor, which requires an explicit limit).
- PM CORRECTION over Sena's draft: the output label uses the normalized form (lowercase) for consistency with the v332 top-N series; the deviation from the PHP anchor's first-seen original casing is recorded explicitly, display casing becomes a phase ii candidate.
- Deterministic output: { items: [ { occupation, count } ], distinctCount, totalValid, excludedEmpty }. items sorted by count desc, tie-break alphabetical asc (locale-independent comparison), truncated to limit. distinctCount = the number of unique normalized values out of totalValid. totalValid = the number of entries that entered the count. An empty input yields { items: [], distinctCount: 0, totalValid: 0, excludedEmpty: 0 }. A limit larger than the number of unique labels returns every label.
- Purely deterministic, no I/O, no Date.now, no random, no em dash.

## Tests
- vitest, min 15 cases: empty input, basic count, case-folding merge, whitespace collapse, alphabetical tie-break, count desc order, limit truncates exactly, a limit larger than the unique labels, a zero limit throws, a non-integer limit throws, a non-array input throws, a non-object element throws, a missing occupation throws, a non-string occupation throws, an empty string lands in excludedEmpty, exact distinctCount.

## Evidence (calibration, honest)
- Occupation as a widely published historical statistical variable (standard classifications: BLS OES, ONS SOC, Eurostat ISCO). HONEST NOTE: the URL was not fetched first-hand in this wake; marked [not yet verified]; it does NOT block the contract because the top-N counting design relies on the tree's own data (consistent with the v331 and v332 pattern). Optional evidence reinforcement in a later wake.

## Gates (mirror v324 to v332)
- npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, dedicated vitest fully passing, em dash 0 in the diff, lockfile NOT changed, scope exactly 2 NEW files.
- Self-merge into develop is FORBIDDEN. Report to PM once the push is done.
