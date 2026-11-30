# CONTRACT STG-V368-TOP-OLDEST-DECEASED (PHASE I, PURE)

Lock date: 23 Oct 2026, 02:0x WIB (PM Ardi, wake-130)
Project: Stemmagraph. Vision item: tree statistics (research pillar 4, webtrees-statistics anchor archive).
Status: phase i pure module without I/O, without UI wiring. Mirror of the v301 oldest-living pattern.
Anti-dup note: the older candidate cumulative-births-by-decade was RETIRED at wake-130, already covered by v352 (computeCumulativeBirthsByDecade in births-by-decade.ts, first-hand PM verification). top-oldest-deceased: NONE in develop (git grep oldest-deceased/OldestDeceased/topOldestDeceased = empty). age-at-death.ts = an age distribution, a different function from this ranking.

## ANCHOR (verified first-hand by PM wake-130)

Reference module: magicsunday/webtrees-statistics wt_statistic.php line 783:
- getTopOldestDeceased(int $limit): array, the Top-N oldest deceased members, each row carrying the XREF, display name, and age in full years. Repository: lifeSpanRepository::topOldestDeceased.
- A pattern reference, NOT a code copy.

## SCOPE (2 new files only)

1. src/lib/stats/top-oldest-deceased.ts
2. src/lib/stats/top-oldest-deceased.test.ts

Touching other files is FORBIDDEN. Self-merging into develop is FORBIDDEN.

## SPECIFICATION

- Function name: computeTopOldestDeceased(members, topN = 10).
- Abstract input: an array of entries { id: string, birthDate: string | null, deathDate: string | null, isAlive: boolean }.
- Candidate: isAlive false AND a validly parsed birthDate AND a validly parsed deathDate. Entries with a null birthDate or deathDate, a wrong format, or a calendar-invalid date are EXCLUDED without throw (consistent with the v301 oldest-living pattern).
- Strict YYYY-MM-DD parser, v301 pattern: a 4-2-2 digit regex, Gregorian calendar validation including leap years (1900-02-29 rejected, 2000-02-29 valid), trim, no fallback to other formats.
- Age at death = full anniversary-aware years between birth and death: death.y - birth.y, minus 1 when the birthday has not yet been reached on the death date; a birthday exactly on the death date means the new age is reached. The date components are read from the local parser result (NOT Date), so it is timezone free.
- Ordering: ageYears DESC, tie birthDate ASC (born earlier first), then id ASC lexicographic.
- topN default 10; topN <= 0 returns an empty array; topN truncates the result.
- Output: Array<{ id: string, ageYears: number }>.
- Deterministic: NO randomness, NO Date.now/new Date on the data path (no now parameter needed because the birth-death range is self-contained). No imports at all, no I/O, no fetch, NO new dependency. Add-only.
- PURE CORE: any commercial code is forbidden.

## TESTS (vitest, dedicated, at least 14 cases)

1. An empty array yields an empty array without throw.
2. One valid deceased entry: one row with the right id + ageYears.
3. Ranking by ageYears DESC even with a shuffled input.
4. topN truncates the result.
5. topN = 0 and a negative topN yield an empty array.
6. Entries with isAlive true are excluded.
7. A null birthDate is excluded; a null deathDate is excluded.
8. An invalid format (abc, 1952/03/10, 1952-3-10) is excluded without throw.
9. Calendar-invalid dates are excluded: 1900-02-29 rejected, 2000-02-29 valid.
10. ageYears tie: ordered by birthDate ASC.
11. A tie on ageYears and birthDate: ordered by id ASC lexicographic.
12. Birthday exactly on the death date: the new age is reached (e.g. born 1950-03-10, died 2020-03-10, age 70).
13. Birthday not yet reached on the death date: the age minus one.
14. Age 0: born and died in the same year before the birthday.
15. Determinism: two different input orders produce an identical output.

## GIT (MANDATORY)

1. git checkout develop && git pull origin develop in /home/zeroclaw/projects/stemmagraph
2. Create the branch improve/stg-v368-top-oldest-deceased FROM develop
3. Work per the AC, granular commits, PUSH every commit to origin
4. Before finishing: git merge develop into the branch, resolve conflicts, push
5. Report: repo, branch name, files changed, local verification results
