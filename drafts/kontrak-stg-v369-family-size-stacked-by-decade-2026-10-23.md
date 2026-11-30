# CONTRACT STG-V369-FAMILY-SIZE-STACKED-BY-DECADE (PHASE I, PURE)

Lock date: 23 Oct 2026, 02:4x WIB (PM Ardi, wake-130)
Project: Stemmagraph. Vision item: tree statistics (research pillar 4, webtrees-statistics anchor archive).
Status: phase i pure module without I/O, without UI wiring.
Anti-dup note: NONE family-size-stacked / stacked-by-decade / FamilySizeStacked in develop (git grep first-hand wake-130). family-size-stats.ts v287 = a whole-tree aggregate distribution, a different function from this decade pivot.

## ANCHOR (verified first-hand by PM wake-130)

Reference module: magicsunday/webtrees-statistics wt_statistic.php line 987:
- getFamilySizeStackedByDecade(): StackedBarPayload, one bar per decade (1900s, 1910s, etc.), stack segments 1/2/3/4+ children. Repository: childrenRepository::familySizeStackedByDecade.
- A pattern reference, NOT a code copy.

## SCOPE (2 new files only)

1. src/lib/stats/family-size-stacked-by-decade.ts
2. src/lib/stats/family-size-stacked-by-decade.test.ts

Touching other files is FORBIDDEN. Self-merging into develop is FORBIDDEN.

## SPECIFICATION

- Function name: computeFamilySizeStackedByDecade(entries).
- Abstract input: an array of entries { referenceYear: number, childIds: string[] }. referenceYear = the family reference year (e.g. the parents' marriage year) supplied by the upper data layer; childIds = the list of child ids (GEDCOM 7 term CHIL, v287 pattern).
- Strict parser, v367 pattern (indexed throw prefixed family-size-stacked-by-decade:): input not an array, entry not an object, referenceYear not a finite integer, childIds not an array of string = THROW, NOT silently filtered.
- Decade = floor(referenceYear / 10) * 10, the same as the v352/v367 pattern.
- Segments per bar per the anchor: one = 1 child, two = 2, three = 3, fourPlus = >= 4. A family with 0 children does NOT enter a stack segment; it is counted separately as childless per bar (an adaptation consistent with the v287 zero bucket, documented).
- Output: { bars: Array<{ decade: number, one: number, two: number, three: number, fourPlus: number, childless: number, total: number }> }. total = one+two+three+fourPlus+childless. Bars ordered decade ASC.
- Leading and trailing empty decades are TRIMMED; an empty decade in the MIDDLE is kept with every segment 0 (v352 pattern). Empty input yields empty bars without throw.
- Deterministic: NO randomness, NO Date/system clock on the data path, aggregation per decade key before building the series so input order does not affect the output.
- No imports at all, no I/O, no fetch, NO new dependency. Add-only. PURE CORE: any commercial code is forbidden.

## TESTS (vitest, dedicated, at least 14 cases)

1. Empty input yields empty bars without throw.
2. One decade with one family of 2 children: bar { two: 1, total: 1 }.
3. Multiple decades ordered ASC even with a shuffled input.
4. fourPlus segment: families with 4, 6, 9 children all land in fourPlus.
5. A family with 0 children lands in childless, not in the stack.
6. total = the sum of the five segments.
7. A middle empty decade is kept with every segment 0.
8. Leading and trailing empty decades are trimmed.
9. Decade boundaries: 1900 and 1909 both fall in decade 1900; 1910 enters 1910.
10. A negative year and a small year (e.g. 45): floor yields the right decade (40, 0) without throw.
11. Throws: input not an array.
12. Throws: entry not an object, referenceYear not an integer (1952.5, NaN, string), childIds not an array.
13. Determinism: two different input orders produce identical bars.
14. Several families in one decade accumulate per segment.

## GIT (MANDATORY)

1. git checkout develop && git pull origin develop in /home/zeroclaw/projects/stemmagraph
2. Create the branch improve/stg-v369-family-size-stacked FROM develop
3. Work per the AC, granular commits, PUSH every commit to origin
4. Before finishing: git merge develop into the branch, resolve conflicts, push
5. Report: repo, branch name, files changed, local verification results
