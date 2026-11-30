# CONTRACT STG-V313-SURNAME-MARRIAGE-MATRIX (PHASE I, PURE)

KUKUH date: 20 Oct 2026, 00:1x WIB (PM Ardi, wake-71)
Project: Stemmagraph. Vision item: tree statistics (research pillar 4, webtrees-statistics anchor archive).
Status: phase i pure module without I/O, without UI wiring. v312/v311 pattern.

## ANCHOR (verified first-hand by PM wake-71)

Reference module: magicsunday/webtrees-statistics src/Statistic.php (GPL-3.0, a pattern reference, NOT a code copy):
- getSurnameMarriageMatrix(int $topN = 8): ChordMatrixPayload, line 156, a symmetric surname x surname matrix for the chord diagram on the Names tab.
- Anchor contract: Top-N surnames by marriage count; a symmetric matrix so [i][j] === [j][i] for every off-diagonal cell.
- Supporting repository: MarriageMatrixRepository::surnameMarriageMatrix.

## SCOPE (2 new files only)

1. src/lib/stats/surname-marriage-matrix.ts
2. src/lib/stats/surname-marriage-matrix.test.ts

FORBIDDEN to touch other files. FORBIDDEN to self-merge into develop.

## SPECIFICATION

- Abstract input: a list of pairs { husbandSurname, wifeSurname } typed string | null. Mapping from FamilyRelationship plus member surname is phase ii work; the pure module accepts only an array of surname pairs.
- A pair with either side null, empty, or whitespace-only lands in skippedMissing and stays out of the matrix.
- A pair with the same surname (case-insensitive) is still counted in the diagonal cell [i][i], consistent with the symmetric matrix.
- Surname normalization: trim. The dedup key is lowercase; the node label uses the first-seen form (spelling variant fold, v311 pattern).
- Node selection: the topN surnames by total involvement (occurrences on the husband or wife side), count DESC, tie key ASC alphabetical.
- Output: { nodes: string[], matrix: number[][], pairs: Array<{ a: string, b: string, count: number }>, skippedMissing: number, totalPairs: number }. pairs sorted by count DESC, tie key ASC.
- matrix[i][j] = the number of pairs between node i and node j; symmetric; the diagonal included.
- Null guard: an empty input array returns null (v267 pattern).
- Deterministic: no randomness, no system clock on the data path, order-insensitive aggregation.
- No server/ imports, no prisma, no fetch, no network, no new dependency. Add-only.

## TESTS (vitest, dedicated, at least 12 cases)

1. An empty array returns null.
2. One pair with different surnames: 2 nodes, a 2x2 symmetric matrix, count 1.
3. A pair with the same surname: one node, the diagonal increments.
4. A capitalization variant (Anshari vs anshari): one node, the first label wins.
5. Whitespace is trimmed.
6. skippedMissing counts null, empty, and whitespace-only.
7. topN cuts the weakest nodes out of the matrix.
8. Count tie: alphabetical key order ASC.
9. Symmetry [i][j] equals [j][i] across several cells.
10. pairs ordered by count DESC.
11. totalPairs and skippedMissing exact.
12. Determinism: a shuffled input order yields an identical output.

## GATES (mirror v311/v312)

- npm ci, the lockfile unchanged (check porcelain before and after).
- npm run build exit 0 (build before vitest, mirror pattern v298/v304/v309).
- npx vitest run src/lib/stats/surname-marriage-matrix.test.ts, all passing.
- npx tsc --noEmit exit 0.
- npm run lint exit 0.
- Grep em dash: NONE in both scope files.
- The baseline of 12 failing test files inherited from the v303 wiring on develop is MANDATORY not to grow.
- Granular commits, push the branch, FORBIDDEN to self-merge into develop.

## BRANCH

improve/stg-v313-surname-marriage-matrix, created from origin/develop df62cef.
