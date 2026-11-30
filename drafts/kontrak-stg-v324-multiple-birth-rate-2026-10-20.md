# CONTRACT v324-STG-MULTIPLE-BIRTH-RATE PHASE I (PM: Ardi, 20 Oct 2026)

## Identity
- Project: Stemmagraph | Item: v324 | Branch: improve/stg-v324-multiple-birth-rate (from origin/develop b73e677)
- Source: PM derivation straight from the webtrees-statistics anchor (wt_statistic.php inventory), inline with pillar 2 (genealogical demographic statistics) of VISION-stemmagraph.
- Anchor: getMultipleBirthRateByCentury wt_statistic.php line 1009, official doc comment: one LineChart series per multiplicity (twins/triplets/quadruplets/quintuplets+), per-century share of dated births, detection of siblings in one FAM with BIRT dates at most 1 day apart.
- Anti-dup: grep twin/multiplebirth/multiple-birth: NONE in src/lib and server (the only 'twin' match is 'between' in 3 unrelated files); NO v324 in drafts and GOAL_HISTORY. Substantively different from children-per-family (v287, child count) and sibling-age-gap (no module yet).

## Scope (ADD-ONLY, 2 new files + this contract)
- src/lib/stats/multiple-birth-rate.ts (PURE module, no server/ imports, no prisma, no fetch)
- src/lib/stats/multiple-birth-rate.test.ts (dedicated vitest)

## Behaviour specification
1. Input: an array FamilyBirthGroup { familyId: string, births: { birthYear: number|null, birthMonth: number|null, birthDay: number|null }[] }. Strict parser, v308-v323 pattern: payload not an array, element not an object, familyId not a string, births not an array, a date field not number/null => THROWS Error with the field name and index. A partial null date is valid.
2. Pairwise inside one family: two births count as a multiple birth when both dates are complete (year+month+day non-null) AND the absolute day difference is <= 1 day (midnight-crossing detection, consistent with the anchor doc comment). The day difference is computed via year-month-day without a time zone (converted to a plain proleptic Gregorian day count: use Date.UTC, deterministic).
3. Multiplicity groups: transitive connectivity inside one family (child A-B twins and B-C twins => triplet A-B-C), multiplicity = group size >= 2.
4. Cohort century from the group birth year: floor(birthYear/100)*100, label "<start>-<start+99>". Every group member MUST be in one century; when it crosses (31 Dec vs 1 Jan of the new year) use the century of the FIRST member (deterministic, fixed by this contract).
5. Output MultipleBirthRatePayload { centuries: { start, label }[], series: { multiplicity: number, cells: { centuryStart, sharePct (round 1 decimal), count }[] }[], totalBirths, datedBirths, multipleBirths }. series carries only multiplicities that actually occur, ordered by multiplicity ascending; cells carry only centuries with a count > 0, ordered by centuryStart ascending. sharePct = count / datedBirths in that century * 100.
6. Empty input / NO groups: the intact payload without throw. Deterministic: no system clock, no randomness, input order does not change the output (aggregation per key).

## Gates (mirror v323)
- npm ci (do NOT change the lockfile); npm run build rc 0; npx tsc --noEmit 0; npx eslint on the 2 new files rc 0; em dash 0 across the whole diff.
- Dedicated vitest fully passing; at least 14 cases covering: twin pairs exactly 0 and 1 day apart, 2 days REJECTED, crossing midnight 31 Dec to 1 Jan, a transitive triplet, strict parser throws (5 shapes), a partial date counted as undated, sharePct rounding, multiple centuries, multiplicity 4, determinism across input order, empty input.

## MANDATORY GIT RULES
1. git checkout develop && git pull origin develop (must be b73e677).
2. git checkout -b improve/stg-v324-multiple-birth-rate.
3. Work according to this specification, granular commits, push origin branch.
4. Before finishing: git merge develop into the branch, resolve any conflict, push.
5. Self-merging into develop is FORBIDDEN and pushing main/staging is FORBIDDEN (the v318-v320 violations are recorded in BOARD). Report: repo, files changed, gates results, branch name. Early commit (minute 5-10) so progress stays visible.
