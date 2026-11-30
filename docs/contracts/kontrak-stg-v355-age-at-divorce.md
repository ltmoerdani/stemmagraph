# CONTRACT V355-STG-AGE-AT-DIVORCE-TRIMMED Phase I (PURE module)

Project: Stemmagraph. Pillar: statistics (pillar 2 of VISION-stemmagraph). Date: 2026-10-22.
Work branch: `improve/stg-v355-age-at-divorce` from origin/develop 6c9aa79. Type: ADD-ONLY 2 new files (module + test) plus this contract on the branch.

## Anchor

`wt_statistic.php` line 935 (doc comment 925-934): `getTrimmedAgeAtDivorceDistributions(): array{0: array<string,int>, 1: array<string,int>}` delegates to `DivorceRepository::ageAtDivorceDistribution('M')` and `('F')` then to `HistogramTrim::dropCoZeroEnds(...)`. Anchor document: two maps of 5 year age bands at divorce (index 0 husband M, index 1 wife F), including an 80+ overflow bucket, zero buckets at the leading and trailing end are dropped symmetrically (co-trim across both series).

## Anti-Duplicate Check (verified first-hand by PM 22 Oct)

Grep `ageAtDivorce|age-at-divorce|age.?at.?divorce` returns NONE in src/ server/ docs/ GOAL_HISTORY drafts. Substantively different from: v325 divorce-widowhood (marriage cohort rate plus widowhood interval), v299 age-at-death (age at death), v280 marriage-age (age at marriage), v347 divorces-by-century (count per century without age).

## Specification of the PURE module `src/lib/stats/age-at-divorce.ts`

- Input: `entries: AgeAtDivorceEntry[]` with `{ sex: string; birthDate: string | null; divorceDate: string | null }`. A pure array transformation, without external imports, without I/O, without Date.now, deterministic.
- Strict parser pattern v308: a malformed entry shape (not an object, field of the wrong type) THROWS an `Error` with prefix `age-at-divorce`. A date that fails the EXACT `YYYY-MM-DD` pattern (Gregorian calendar validation including leap years, living-stats/oldest-living pattern) is dropped per record into a counter, NOT thrown.
- `divorceDate` before `birthDate` is dropped into `excludedNegative` (child-mortality precedent).
- `sex` other than `M` and `F` goes into `excludedOtherSex`, not into a series.
- Age: full anniversary-aware years from birthDate to divorceDate (marriage-age pattern). 5 year buckets labelled `'0-4'`, `'5-9'`, `'10-14'`, ... `'75-79'`, overflow `'80+'`.
- Output: `{ husband: Record<string, number>; wife: Record<string, number>; excludedInvalid: number; excludedNegative: number; excludedOtherSex: number }`. Both series always have an identical key set (the union of the remaining buckets) and the bucket order is ascending.
- Co-trim (HistogramTrim::dropCoZeroEnds semantics): from the leading end, while BOTH series are zero in the foremost bucket, drop that bucket from both; do the same from the trailing end; interior zero buckets are kept as they are. Empty input or all records dropped: both series `{}` without a throw.
- vitest test `age-at-divorce.test.ts` at least 16 cases: happy path both series, 80+ overflow band, leading co-trim, trailing co-trim, two-sided co-trim, interior zero kept, a series that is zero on one side does not remove the bucket (the pair is non-zero), parser throw prefix, invalid date dropped, leap year, DIV before birth, other sex, empty input, input order determinism, ascending key order, exclusion counters.

## Gates (mirror v349 to v354)

`npm ci`, `npm run build` (vite, without DATABASE_URL), `npm run lint`, `npx tsc --noEmit`, dedicated vitest fully passes, the `src/lib/stats` regression does not lower the baseline, em dash 0 in all files, lockfile and package.json unchanged, pure-core guard passes. FORBIDDEN to merge into develop yourself.
