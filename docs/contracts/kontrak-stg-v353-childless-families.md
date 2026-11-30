# GOAL Contract v353-STG-CHILDLESS-FAMILIES Phase I

- Project: Stemmagraph (T0d statistics). Priority #2. Base: origin/develop 6c9aa79 (merge v352).
- Official anchor: wt_statistic.php getChildlessFamiliesDistribution line 1046 which delegates to childrenRepository::childlessFamiliesDistribution. Official semantics: breakdown of families without children for a donut chart, each entry holds a string label, an int value, and a string class (the three official Webtrees donut classes).
- Anti-Duplicate Check: grep childless returns NONE in src server GOAL_HISTORY. family-size-stats (family size buckets zero/1-2/3-4/5+) differs in substance: that is a numeric aggregate per bucket, this is a labelled per-category breakdown for a donut. top-largest-families and most-children-per-person also differ in substance. CLEAN.
- Scope: EXACTLY 2 NEW files in src/lib/stats/: childless-families.ts + childless-families.test.ts. FORBIDDEN to touch other files, the lockfile, the server.
- Module API (pure, deterministic, without any):
  - computeChildlessFamilies(entries: unknown): ChildlessFamiliesResult
  - input: an array of indexed entries; each entry must be an object with a non-empty string field label and a non-negative integer number value. Entries that do not satisfy the contract THROW an Error (message prefix childless-families:) for: input not an array, entry not an object with an index, label not a string or empty, value not an integer number or negative.
  - ChildlessFamiliesResult: { total: number, classes: Array<{ label: string, value: number, kind: ChildlessKind }> }
  - kind is mapped from the label case-insensitively, normalising spaces and hyphens: containing childless without a qualifier = 'childless'; containing have children / with children / has children = 'withChildren'; otherwise = 'other'. The PHP class property is not replicated because it is tied to presentation, the TypeScript kind is its semantic counterpart.
  - total = the sum of all values; an empty array produces total 0 and empty classes.
- Test: vitest at least 14 cases: empty, one entry, two entries, accurate total, kind mapping childless, kind mapping withChildren (variants have children, with children, has children, mixed case), kind mapping other, normalisation of hyphens and spaces, input not an array throws, entry not an object throws, empty label throws, label not a string throws, negative value throws, fractional value throws.
- Gates: npm ci, npx vitest run on the new file (fully passes), npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, em dash 0 in the diff, the genealogy baseline must not drop.
- Process: early commit at minute 5 to 10, push origin branch improve/stg-v353-childless-families. FORBIDDEN to merge into develop yourself (v318-v320 v336 v338 violations recorded). FORBIDDEN to touch main and staging. Report: repo, changed files, gates result, branch name.
