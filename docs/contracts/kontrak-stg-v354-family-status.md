# GOAL Contract v354-STG-FAMILY-STATUS Phase I

- Project: Stemmagraph (T0d statistics). Priority #2. Base: origin/develop 6c9aa79 (merge v352).
- Official anchor: wt_statistic.php getFamilyStatusData line 267 which delegates to familyRepository::classifyLivingIndividuals. Official semantics: marital status breakdown for a donut chart of living individuals, classification precedence current > divorced > widowed > single, four slices whose sum is exactly the total number of living individuals without clamping, each entry holds a string label, an int value, and a string class.
- Anti-Duplicate Check: grep MaritalBucket, familyStatus, family-status, maritalBucket returns NONE in src/lib/stats and server. The maritalStatus field in schema.prisma line 135 is used only on the GEDCOM import/export path and for share/privacy, NONE in a statistics module. GOAL_HISTORY has NONE for v354, drafts have NONE for v354. CLEAN.
- Scope: EXACTLY 2 NEW files in src/lib/stats/: family-status.ts + family-status.test.ts. FORBIDDEN to touch other files, the lockfile, the server.
- Module API (pure, deterministic, without any):
  - computeFamilyStatus(entries: unknown): FamilyStatusResult
  - input: an array of indexed entries; each entry must be an object with a string field maritalStatus. Entries that do not satisfy the contract THROW an Error (message prefix family-status:) for: input not an array, entry not an object with an index, maritalStatus not a string, or a value not among the four canonical ones (married, single, widowed, divorced) after trim and lowercase.
  - FamilyStatusResult: { total: number, classes: Array<{ label: string, value: number, kind: FamilyStatusKind }> }
  - FamilyStatusKind = 'married' | 'single' | 'widowed' | 'divorced'.
  - Output ALWAYS four entries in a fixed order: Married, Single, Widowed, Divorced (mirroring the webtrees anchor that emits four buckets with ?? 0). An empty array produces total 0 and four entries with value 0.
  - total = the sum of the values of the four entries.
  - PM design decision: the PHP class property is not replicated because it is tied to presentation, replaced by a TypeScript kind as its semantic counterpart (consistent with the v353 decision).
- Test: vitest at least 15 cases: empty (four zero entries, total 0), one married entry, one single entry, one widowed entry, one divorced entry, a mix of two kinds, a mix of four kinds, accurate total, case-insensitive (MARRIED, Widowed), space trim (surrounding spaces around single), throw input not an array, throw entry not an object, throw maritalStatus not a string, throw unknown value (engaged), output order stays married single widowed divorced.
- Gates: npm ci, npx vitest run on the new file (fully passes), npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, em dash 0 in the diff, the genealogy baseline must not drop.
- Process: early commit at minute 5 to 10, push origin branch improve/stg-v354-family-status. FORBIDDEN to merge into develop yourself (v318-v320 v336 v338 violations recorded). FORBIDDEN to touch main and staging. Report: repo, changed files, gates result, branch name.
