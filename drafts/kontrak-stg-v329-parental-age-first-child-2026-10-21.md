# CONTRACT v329-STG-PARENTAL-AGE-FIRST-CHILD PHASE I (LOCKED by PM wake-91, 21 Oct 2026)

- Project: Stemmagraph (T0d statistics, a pillar derivative of data-grade). Repo: /home/zeroclaw/projects/stemmagraph.
- Official anchor: wt_statistic.php lines 715-724 getTrimmedAgeAtFirstChildDistributions delegating to ParenthoodRepository::ageAtFirstChildDistribution('M') and ('F') plus HistogramTrim::dropCoZeroEnds; the doc at lines 727-734 mentions the per-decade mean trend as the phase ii buffer. Phase i = 5-year band histogram per parent sex.
- Anti-dup (PM wake-91 verification): grep parental and age-at-first: NONE in src/ and server/; NO v329 in GOAL_HISTORY and drafts/; substantively different from v318 couple-age-gap (partner age gap), v280 marriage-age (age at marriage), v287 children-per-family (child count), v324 multiple-birth (multiple births).
- Branch: improve/stg-v329-parental-age-first-child from origin/develop ea50530. Scope: EXACTLY 2 NEW files, ADD-ONLY: src/lib/stats/parental-age-first-child.ts and src/lib/stats/parental-age-first-child.test.ts (test, min 14 cases below). Mirror of the v301..v328 pure-module gates.

## Specification of the pure module parental-age-first-child.ts

1. Input: Array<FirstChildRecord>. FirstChildRecord = { childId: string, birthDate: GedDate | null, father: ParentRef | null, mother: ParentRef | null }; ParentRef = { id: string, birthDate: GedDate | null }; GedDate = { dateKind: string, yearStart: number | null, monthStart: number | null, dayStart: number | null }.
2. Strict parser following the couple-age-gap v318 pattern: an input that is not an array throws Error; an element that is not an object throws an indexed Error; a missing or non-string childId or ParentRef.id throws Error; birthDate may be null BUT when it is neither an object nor null it throws Error; dateKind MUST be a string; yearStart monthStart dayStart MUST be number or null. Error messages use the parental-age-first-child prefix and the field path.
3. Date validity: only EXACT with all three components filled, month 1-12, day 1-31 (exactYmd pattern from marriage-age.ts). An invalid or null date: the record is ignored for that series, NOT thrown.
4. Parent age at the child birth: fullYears anniversary-aware (v267 v280 pattern). A negative age is dropped.
5. First child per parent: for each parent id, pick the child with the earliest birth date; tie-break childId ascending; a parent counts once even when it appears in many child records.
6. Two independent series: father and mother. 5-year bands: 0-4, 5-9, 10-14, etc., label 'n-m'. Leading and trailing bands with count 0 are dropped (HistogramTrim dropCoZeroEnds); interior empty bands are KEPT; a series without data = an empty bands array.
7. Deterministic output: { father: { bands: Array<{ label: string, count: number }>, count: number }, mother: { bands: Array<{ label: string, count: number }>, count: number } }; count = the number of valid parents with a computed first-child age per series.
8. Pure: no I/O, no Date.now, no random, a deterministic order from the input.

## Vitest tests, min 14 cases

(1) empty input, both series empty; (2) one child with a father plus a mother, correct band; (3) the first child is not the first input record (the chronologically earlier child sits in second position); (4) tie-break childId ascending; (5) father null: the father series is empty, the mother series filled; (6) a non-EXACT birthDate dropped from the series; (7) a partial date component dropped; (8) a negative age dropped; (9) exact 5-year bands for several ages; (10) leading zero trimmed; (11) trailing zero trimmed; (12) interior zero kept; (13) two fully independent series; (14) the parser throws for a non-array input; (15) the parser throws for a non-object element; (16) the parser throws for a missing childId.

## Gates (mirror v324-v328)

- npm run build rc 0 (pure-core guard prebuild OK, NO commercial pattern).
- npx tsc --noEmit rc 0.
- npx eslint on both files rc 0.
- dedicated vitest, at least 14/14 passing.
- em dash 0 across the whole diff; lockfile NOT changed; scope exactly 2 new files.

## Execution discipline

- Early commit at minute 5-10 (module first, test after), push origin after each commit.
- Sync first: git merge origin/develop into the branch before starting when develop has moved.
- Self-merge into develop is FORBIDDEN. Report to PM once the push is stable.
