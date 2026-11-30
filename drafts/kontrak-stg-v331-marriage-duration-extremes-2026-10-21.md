# Contract v331-STG-MARRIAGE-DURATION-EXTREMES phase i (LOCKED by PM wake-93, 21 Oct 2026)

## Anchor (verified first-hand by PM wake-93, the raw GitHub file read directly)
- magicsunday/webtrees-statistics src/Repository/MarriageRepository.php: durationDistribution() line 210, longestMarriageRecord() line 229, shortestMarriageRecord() line 272, getMarriageDurationExtremes(topN=3) line 319. Constants: DURATION_BUCKET 10 (line 73), DURATION_MAX 60 (line 75), MAX_PLAUSIBLE_SPOUSE_AGE 90 (line 120). Source: https://raw.githubusercontent.com/magicsunday/webtrees-statistics/main/src/Repository/MarriageRepository.php

## Anti-dup (CLEAN, first-hand PM wake-93)
- grep marriageDuration, durationDistribution, longestMarriage, shortestMarriage, duration-extremes: NONE in src and server develop. NO v331 in GOAL_HISTORY and drafts. Substantively different from: v318 couple age gap (birth age difference), v325 widowhood interval (MARR to death), v327 remarriage interval (death to remarriage), v329 parental age first child.

## Pure module spec
- Files MANDATORY EXACTLY 2 NEW, add-only: src/lib/stats/marriage-duration.ts and src/lib/stats/marriage-duration.test.ts. Touching other files is FORBIDDEN, changing the lockfile is FORBIDDEN.
- Input: a list of families { familyId, marriageDate, divorceDate, spouse1DeathDate, spouse2DeathDate }. marriageDate is MANDATORY present and EXACT ymd; when missing it throws Error; a non-EXACT or partial value is silently dropped (single record). Optional fields: non-EXACT or partial is treated as null. Strict parser, v308 to v330 pattern: an input that is not an array throws Error, an element that is not an object throws Error, a missing or non-string familyId throws Error.
- End resolution: the end candidates are divorceDate and the two spouse deathDates that are LARGER than marriageDate (full days). end = the smallest candidate. No candidate: the record is dropped from the distribution and the extremes (a union without an ending event cannot be measured). endReason = divorce when divorceDate is exactly the smallest candidate, otherwise death.
- durationYears = full integer years (anniversary) of end minus marriageDate. durationDays = the full UTC day difference.
- Distribution: 10-year buckets, label n-m ascending (0-9, 10-19, up to 60+), only unions with MARR and an end, output { buckets: [ { band, count } ] } ascending, empty buckets kept with count 0.
- longestMarriageRecord: maximum years, years less than or equal to 0 dropped, years above 90 dropped (plausibility cap), tie-break familyId strcmp ASC, output null when empty.
- shortestMarriageRecord: unit DAYS (NOT years), an end on the same day (days 0) dropped, minimum days, tie-break familyId strcmp ASC, output null when empty.
- getMarriageDurationExtremes(topN default 3): { shortest: [...], longest: [...] } each element { familyId, years, days, endReason }, the cap of 90 applies to both columns, one familyId MUST NOT appear in both columns at once (longest wins), shortest sorted ascending by days, longest descending by years, tie-break familyId strcmp.
- Deterministic output, pure, no I/O, no Date.now, no random, no em dash.

## Tests
- vitest, min 14 cases: empty input, edge buckets 0 and 60 and 61+ (60+), an end exactly on the anniversary, an end before MARR ignored, DIV not the smallest candidate so death wins, no end dropped, a non-EXACT DIV treated as null, tie-break familyId, the cap of 90 in longest and in extremes, shortest in days, an end on the same day dropped, top-N without duplicating a family across both columns, throws for a non-array, throws for a non-object element, throws for a missing marriageDate.

## Gates (mirror v324 to v330)
- npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, dedicated vitest fully passing, em dash 0 in the diff, lockfile NOT changed, scope exactly 2 NEW files.
- Self-merge into develop is FORBIDDEN. Report to PM once the push is done.
