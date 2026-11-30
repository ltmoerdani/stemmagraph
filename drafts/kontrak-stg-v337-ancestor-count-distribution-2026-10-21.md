# CONTRACT V337-STG-ANCESTOR-COUNT-DISTRIBUTION (PHASE I PURE MODULE)

Lock date: 2026-10-21 (PM Ardi, wake-104). Project: Stemmagraph. An independent PM derivation item (improver timeout persistent), queued serially behind v335 v336.

## FIRST-HAND VERIFIED ANCHOR

wt_statistic.php line 1067: getAncestorCountDistribution() delegating to kinshipRepository->ancestorCountDistribution(). Doc comment: histogram of known-ancestor counts per individual, 4-generation walk, 3-wide buckets.

## ANTI-DUP

git grep ancestorCount in src/ and server/ develop: NONE. Substantively different from tree-health.ts: computeGenerationDepth measures the maximum depth of a single root (one number), computePedigreeCompleteness measures the filled-slot ratio per generation. This module is a tree-level AGGREGATE histogram: how many individuals have 0-3 known ancestors, 4-7, etc. GOAL_HISTORY: NO similar entry.

## LOCKED DESIGN

One pure module computeAncestorCountDistribution + one test file. File names: ancestor-count-distribution.ts and ancestor-count-distribution.test.ts in src/lib/stats/.

Input: an array of entries following the v331 v333 module pattern: { personId?: string, ancestors?: string[] } (the list of known ancestor ids per individual, already filtered to at most 4 generations on the data side; the module does not walk the graph, it accepts ready counts). Strict parser: a non-object entry throws an indexed Error, a missing or non-string personId throws indexed, a missing or non-array ancestors throws indexed, a non-string ancestors element throws indexed, prefix ancestor-count-distribution. Duplicate ids inside one entry are deduped (children-per-family Set pattern).

3-wide buckets, internal to this contract: 0-3, 4-7, 8-11, 12-15 (generations 1-4 are theoretically 15 slots; 15 lands in bucket 12-15).

Deterministic output: { buckets: Array<{ label: string, count: number }>, totalPersons: number, totalKnownAncestors: number }. buckets ALWAYS 4 entries ascending (labels '0-3', '4-7', '8-11', '12-15'), count = the number of individuals in that bucket (may be 0). totalPersons = every valid entry. totalKnownAncestors = the number of unique deduped ancestors across all entries.

Purely deterministic: no I/O, no Date.now, no random, no em dash.

## VITEST TESTS, MINIMUM 15 CASES

1. Empty input: 4 buckets with count 0, zero totals.
2. Basic distribution across buckets.
3. Dedupe of duplicated ancestors inside one entry.
4. An individual without ancestors lands in bucket 0-3.
5. 15 ancestors (a full 4 generations) land in 12-15.
6. 16 ancestors stay in 12-15 (clamp, 4-generation walk).
7. Exact totalKnownAncestors across entries.
8. Throws: a non-array input.
9. Throws: a non-object entry.
10. Throws: missing personId.
11. Throws: non-string personId.
12. Throws: missing ancestors.
13. Throws: non-array ancestors.
14. Throws: a non-string ancestors element.
15. buckets always 4 entries ascending by label, count a non-negative integer.

## GATES (MIRROR V331 V333 V334)

1. Scope ADD-ONLY exactly 2 new files in src/lib/stats/. Nothing else touched, lockfile NOT changed.
2. npm ci; dedicated vitest fully passing; npm run build rc 0; npx tsc --noEmit rc 0; eslint rc 0 on the new files.
3. Em dash 0 in both files.
4. PURE CORE: NO commercial code.
5. Granular commits on the task branch, push origin after each commit, WIP commit at minute 5 to 10.
6. Self-merge into develop is FORBIDDEN. Touching main, staging is FORBIDDEN.
