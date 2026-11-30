# CONTRACT V344-STG-SIBLING-AGE-GAP PHASE I (2026-10-21)

Project: Stemmagraph. Branch: improve/stg-v344-sibling-age-gap from origin/develop 35f92c4. PM Ardi wake-111.

## 1. Anchor

wt_statistic.php lines 976 to 985: getSiblingAgeGapDistribution(): array delegating to childrenRepository->siblingAgeGapDistribution(). Official anchor doc comment: Distribution of gaps (years) between consecutive siblings. Verified first-hand by PM wake-111 (sed over lines 970 to 1000 in the reference repo).

## 2. Anti-dup

git grep siblingAgeGap / sibling-age-gap: NONE on origin/develop src and server (first-hand 21 Oct). git log --all -- '*sibling-age-gap*': NO commit has ever existed (the v342 wake-110 incident lesson applied in full: check the git log --all path first). The only existing sibling* module is sibling-death-clusters (v315, different substance: mortality per year, NOT a birth gap). The mention in contract v324 is only a "module not existing yet" note, NOT a module. BOARD and GOAL_HISTORY: NO v344.

## 3. Interface (module src/lib/stats/sibling-age-gap.ts)

export interface SiblingAgeGapSibling { id: string; birthDate: string }
export interface SiblingAgeGapFamily { familyId: string; children: SiblingAgeGapSibling[] }
export interface SiblingAgeGapResult { gapsByYears: Record<string, number>; totalPairs: number; familiesCounted: number; maxGap: number | null }
export function computeSiblingAgeGap(families: unknown, options?: { maxGapCap?: number }): SiblingAgeGapResult

## 4. Semantics and strict parser

- GAP DEFINITION: for each family, sort the dated children by birthDate ascending; the gap is computed between CONSECUTIVE PAIRS only (sibling i and i+1); the gap in full YEARS = the calendar-year difference of the birth dates (the year component), NOT a day difference. Reason: the anchor speaks of gaps (years) between consecutive siblings.
- families must be an array; each entry is an object { familyId: string; children: array }; each child is an object { id: string; birthDate: string }; a violation throws Error with a message starting 'sibling-age-gap' naming the family or child index.
- birthDate format must be YYYY-MM-DD (v339 pattern): anything else throws indexed; month 1 to 12, a calendar-valid day including the leap 29 Feb, a non-leap 29 Feb throws.
- A family with fewer than 2 dated children: skipped for the gap computation BUT not an error (the anchor only counts gaps, a 1-child family has no gap).
- A family with a duplicate familyId: EVERY occurrence is still counted (the anchor repo does not dedupe), BUT familiesCounted counts the unique families that contributed at least one pair.
- gapsByYears: string keys of the gap year '1', '2', '3', etc. (year >= 1 because sorting is ascending and unique dates per child are not assumed; a gap of 0 for same-year twins enters key '0').
- options.maxGapCap integer >= 1, default 30: a gap above the cap still enters totalPairs BUT its bucket is merged into the key `>=${maxGapCap}` (a literal key such as '>=30'). An invalid cap throws with the same prefix. The cap keeps the output bounded, mirroring the spirit of the anchor histogram.
- totalPairs: the number of all consecutive pairs counted across families. maxGap: the largest gap counted, null when there is NO pair (anchor nullable pattern).
- Deterministic: the input order of families does not affect the output (accumulation in a map); NO randomness, NO system clock.

## 5. Vitest (src/lib/stats/sibling-age-gap.test.ts)

Minimum 15 cases, MANDATORY to cover: the basic case of one family with 3 children and consecutive gaps; a gap of 0 for same-year twins enters key '0'; multiple families accumulated; an undated child gives NONE (input without undated children in this scope because birthDate must be a valid string, so the case is a 1-child family skipped); an empty family and empty children; shuffled families input order gives an identical result; a custom maxGapCap merging into key '>=N'; the default maxGapCap 30; an invalid maxGapCap throws; a non-array input throws; a non-object family entry throws; a non-string familyId throws; non-array children throws; a non-object child throws; a non-string id throws; a non-string birthDate throws; a wrong format throws; months 00 and 13 throw; a leap 29 Feb valid and a non-leap one throws; the message prefix via the regex /sibling-age-gap/; exact totalPairs; exact unique familiesCounted; exact maxGap, null when empty.

## 6. QA gate (identical to v341 v343)

npm ci rc 0; npx vitest run on the test file, all pass; npm run build rc 0; npx tsc --noEmit rc 0; eslint on BOTH item files rc 0 (do NOT lint the whole repo); em dash 0; lockfile NOT changed; scope EXACTLY 2 new files plus the contract.

## 7. Boundaries

Merging into develop/main/staging yourself is FORBIDDEN. Forbidden to touch main or staging. Pure core without commercial code. Working branch: improve/stg-v344-sibling-age-gap.
