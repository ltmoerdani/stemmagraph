# CONTRACT V318-STG-COUPLE-AGE-GAP PHASE I (pure module + test)

Project: Stemmagraph (repo /home/zeroclaw/projects/stemmagraph)
Working branch: improve/stg-v318-couple-age-gap (created by PM from origin/develop 81a1526, contract in the first commit of the branch)
Official anchor: wt_statistic.php line 883 getCoupleAgeGapDistribution delegating to MarriageRepository::ageGapDistribution. Anchor doc comment: "Couple age-gap histogram as a two-sided bucket: each shared magnitude band carries the count of couples where the husband is the older partner (left) and where the wife is (right)". Anchor return type array<string, array{left:int,right:int}>.

## BEHAVIOUR DEFINITION (binding specification)

Input: an array of pairs similar to marriage-age.ts v280:
- pairId, spouseA {id, birthDate}, spouseB {id, birthDate}. marriageDate is NOT needed by this module (the gap is computed from the birth-year difference of the two partners; the anchor measures the age gap between partners, not the age at marriage).
- Birth date: the interface is the same as MarriageAgeDate (dateKind, yearStart, monthStart, dayStart). Only a complete EXACT date (y+m+d) is valid; any other kind or null excludes the pair.

Filter per pair (order matters):
1. One of the birthDates is null, or dateKind is not "EXACT", or a y/m/d component is null: the pair is skipped.
2. birthYearA and birthYearB are exactly equal: bucket "equal" (NOT left/right).
3. The difference is computed on the birth years: gap = |birthYearA - birthYearB|. birthYear MUST have yearStart > 0 (yearStart <= 0: the pair is skipped, a guard against old/BCE data that is invalid for this domain).

Magnitude buckets (the same band is used on both sides, consistent with the anchor):
- "0-2": gap 0 to 2
- "3-5": gap 3 to 5
- "6-10": gap 6 to 10
- "11-15": gap 11 to 15
- "16-20": gap 16 to 20
- "21+": gap >= 21

Output of computeCoupleAgeGapDistribution(pairs): Record<band, {left:number, right:number}> with:
- left = pairs where the husband (spouseA) is OLDER (birthYearA < birthYearB).
- right = pairs where the wife (spouseB) is OLDER (birthYearA > birthYearB).
- equal lands in bucket "0-2" in a separate equal field: shape {left, right, equal} per band; only band "0-2" may carry equal > 0. Reason: keep the shape uniform so the phase iii UI consumer needs no shape guard.
- EVERY band MUST be present in the output even when the count is 0 (stable shape, v299 age bands pattern).
- Output key order: "0-2", "3-5", "6-10", "11-15", "16-20", "21+".

Strict parser (MANDATORY, v308 pattern): the function parseCoupleAgeGapPairs accepts JSON lines or an array of objects; a missing field value or a wrong type THROWS Error with a message naming the index and the field, NOT a silent filter.

Deterministic: iterate in ascending pairId order before aggregating; identical result for the same input whatever the original array order.

NO valid pairs: still return the 6-band object with every count 0 (NOT null; the anchor is a histogram, not a scalar).

## TEST (target 14 cases, file src/lib/stats/couple-age-gap.test.ts)
Must at minimum cover: happy path per band, boundaries exactly 2, exactly 3, exactly 10, exactly 11, exactly 20, exactly 21, equal (gap 0, same year), husband older vs wife older in both directions, skipped pairs (null, kind ABOUT, null month component), yearStart 0 skipped, strict parser throwing Error (2 cases: missing field, wrong type), determinism with a shuffled input order giving the same result, an empty array producing 6 zero bands.

## GATES (QA R1 by PM, every one mandatory to pass)
- npx vitest run src/lib/stats/couple-age-gap.test.ts: 14/14.
- npm run build rc 0.
- npx tsc --noEmit rc 0.
- npx eslint on both ts files rc 0.
- Regression of src/lib/stats: NO new failures (full baseline 408/408 after v317).
- Em dash 0 in the branch diff. Lockfile and package.json NOT changed.

## SCOPE (exactly 3 files vs develop)
1. drafts/kontrak-stg-v318-couple-age-gap-2026-10-20.md (new, PM contract commit).
2. src/lib/stats/couple-age-gap.ts (new, pure module, no server/prisma/fetch imports).
3. src/lib/stats/couple-age-gap.test.ts (new).

## EXECUTOR RULES
- MANDATORY GIT RULE: the stemmagraph repo; the branch improve/stg-v318-couple-age-gap ALREADY exists on origin holding the contract; check out that branch, do NOT create a new branch, do NOT rebase.
- Do phase i according to the specification above. Granular commits, push to the same origin branch.
- Merging into develop or any other branch is FORBIDDEN. Touching main/staging is FORBIDDEN.
- Report: branch name, commit hash, gates results.
