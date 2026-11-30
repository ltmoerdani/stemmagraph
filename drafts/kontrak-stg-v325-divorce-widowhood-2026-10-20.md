# CONTRACT v325-STG-DIVORCE-WIDOWHOOD PHASE I (PM: Ardi, 20 Oct 2026)

## Identity
- Project: Stemmagraph | Item: v325 | Branch: improve/stg-v325-divorce-widowhood (from origin/develop 68a62ac)
- Source: PM derivation from the improver GOAL-325 draft (drafts/draft-goal-325-stg-divorce-cohort-widowhood-2026-10-20.md, validated by PM wake-85), inline with pillar 2 (genealogical demographic statistics) of VISION-stemmagraph.
- Anchor: the webtrees-statistics Family tab cards "divorce cohort rate" and "widowhood interval" (README line 139, verified by PM via a repo fetch on 20 Oct). Phase i = two PURE functions in ONE module + ONE test file.
- Anti-dup: grep divorce/widowhood/mourning in src/lib and server: NO stats module (only the maritalStatus type in src/types/family.ts and the existing GEDCOM DIV import path in importFamilies/citationApply); NO v325 in GOAL_HISTORY. Substantively different from marriage-age (v280, age at marriage) and marriage-months (v283, MARR month distribution).

## Scope (ADD-ONLY, 2 new files + this contract)
- src/lib/stats/divorce-widowhood.ts (PURE module, no server/ imports, no prisma, no fetch)
- src/lib/stats/divorce-widowhood.test.ts (dedicated vitest)

## Behaviour specification
1. Shared input: an array FamilyUnionInput { unionId: string, marriageDate: StdDate | null, divorceDate: StdDate | null, spouses: { id: string, sex: M or F, deathDate: StdDate | null }[] }. StdDate = { dateKind: string, yearStart: number | null, monthStart: number | null, dayStart: number | null } following the MarriageAgeDate pattern (v280). Strict parser, v308-v324 pattern: payload not an array, element not an object, unionId not a string, spouses not an array, a spouse element not an object, id not a string, sex not M/F, a date not an object/null, a StdDate field not number/null => THROWS Error naming the field and index. Only dateKind EXACT enters the count; any other kind is equivalent to null.
2. Divorce cohort rate: decade cohort from the EXACT marriage year, dec = floor(year/10)*10, label example 1950s. Denominator = every union with an EXACT marriageDate in that decade (whatever the final status). Numerator = the same unions with an EXACT divorceDate. ratePct = numerator/denominator*100 rounded to 1 decimal. The decades part of the output: { decadeStart, label, denominator, divorces, ratePct }[], ordered by decadeStart ascending, only decades with denominator > 0.
3. Widowhood interval: for a union with EXACTLY 2 spouses, the pair is valid when BOTH have an EXACT deathDate and the sexes are M and F (one pair per union). The interval = full years (floor, absolute value) between the earlier death and the death of the partner. It is attributed to the sex that was LEFT BEHIND (survivor): the interval belongs to the survivor sex. survivor = the one who died first; when the death dates are exactly equal the pair is REJECTED (it is not deterministic who died first). The widowhood part of the output: { survivors: { sex, count, medianYears (round 1 decimal, null when NONE), intervals: number[] }[] }. survivors ordered sex M then F; intervals ascending.
4. Whole output DivorceWidowhoodPayload { decades, widowhood: { survivors }, totalUnions, exactMarriages, divorces, widowhoodPairs }. Empty input: the intact payload without throw. Fully deterministic: no system clock, no randomness, input order does not change the output (aggregation per key).
5. Compute the years via tuple difference (y,m,d): interval = yearDiff minus 1 when the month-day tuple of the partner death has not yet been reached on the survivor death date, absolute value. Without Date.now.

## Gates (mirror v324)
- npm ci (do NOT change the lockfile); npm run build rc 0; npx tsc --noEmit 0; npx eslint on the 2 new files rc 0; em dash 0 across the whole diff.
- Dedicated vitest fully passing; at least 14 cases covering: divorce rate for one decade, multiple decades, a union without a date dropping out of the denominator, a non-EXACT dateKind dropped, strict parser throws (6 shapes), widowhood interval for survivor F and M, equal death dates dropped, a non-EXACT death dropped, even median (mean of the two middle values) and odd median, 1-decimal rounding, determinism across input order, empty input.

## MANDATORY GIT RULES
1. git checkout develop && git pull origin develop (must be 68a62ac).
2. git checkout -b improve/stg-v325-divorce-widowhood (if the branch already exists locally or on origin, use it directly, do NOT recreate it).
3. Work according to this specification, granular commits, push origin branch.
4. Before finishing: git merge develop into the branch, resolve any conflict, push.
5. Self-merging into develop is FORBIDDEN and pushing main/staging is FORBIDDEN (the v318-v320 violations are recorded in BOARD). Report: repo, files changed, gates results, branch name. Early commit (minute 5-10) so progress stays visible.
