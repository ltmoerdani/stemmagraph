# CONTRACT v321-STG-DEATH-HEATMAP PHASE I (2026-10-20)

PM: Ardi. Executor: fullstack (Raka). Branch: improve/stg-v321-death-heatmap from origin/develop 54dd711. Self-merge into develop is FORBIDDEN (the process violations in v318-v320 are recorded and reaffirmed: the executor does NOT merge, it reports and waits for PM).

## Anchor
wt_statistic.php line 555 getDeathHeatmapByPeriodMonth(): HeatmapPayload delegating to LifeSpanRepository::eventHeatmapByPeriodMonth('DEAT'). Semantics: deaths faceted per 25-year period x calendar month, a heatmap of 12 months x N periods, symmetric to the v320 birth heatmap (merged as 54dd711).

## Anti-dup
Grep death-heatmap and heatmap (outside birth-heatmap): NONE in src/ server/ GOAL_HISTORY drafts (verified by PM 20 Oct 12:1x). v321: NONE in GOAL_HISTORY. Different from v312 death-seasonality (monthly aggregate across years, NOT a period x month matrix) and from v320 (BIRT vs DEAT).

## Scope (exactly 3 files)
1. src/lib/stats/death-heatmap.ts (new, PURE module: no server/ imports, no prisma, no fetch)
2. src/lib/stats/death-heatmap.test.ts (new, vitest)
3. drafts/kontrak-stg-v321-death-heatmap-2026-10-20.md (already on the branch, do not change it)
Lockfile and package.json are FORBIDDEN to change.

## Behaviour specification (full mirror of v320, DEAT domain)
Input: an array DeathDateEntry { yearStart: number | null, monthStart: number | null } (PartialDate pattern, mirror of birth-heatmap.ts).

Two clearly separated inspection layers (v308/v318/v319/v320 pattern):
- Strict parser THROWS Error with the field name and the element index for a wrong payload shape (not an array, element not an object, field type not number/null). A silent filter at the parser level is FORBIDDEN.
- Values outside the domain are valid invalid data: yearStart null, monthStart null, monthStart outside [1,12], yearStart <= 0 (BCE guard). Skipped from the matrix and counted in invalidDates.

Period: period index = floor(yearStart / 25) * 25 (a 25-year bucket, even down to 0). Label = "<start>-<start+24>", example 1950-1974. Only periods holding at least 1 valid death enter the output, ordered ascending by start.

Output DeathHeatmapPayload:
- months: fixed tuple [1..12]
- periods: array { start: number, label: string } ascending
- matrix: number[][] where matrix[i][m-1] = the death count for period i and month m (rows aligned with periods, 12 columns always)
- validDeaths: number, invalidDeaths: number

Output semantics: an empty input or an all-invalid input still returns { months: [1..12], periods: [], matrix: [], validDeaths: 0, invalidDeaths: N } without throw.

## Tests (mirror v320, target 16 to 18 cases)
Boundaries: year 1949 (period 1925-1949), 1950 (1950-1974); months 1 and 12 accepted; months 0 and 13 invalid; yearStart null, monthStart null, yearStart 0 and negative invalid; the parser throws for a non-object element and a wrong type with the field name in the message; determinism across two identical runs; empty input; single period vs multi period ascending; aggregate counts correct for a mixed case.

## Gates (every one mandatory to pass)
1. npx vitest run src/lib/stats/death-heatmap.test.ts : all pass
2. npm run build : rc 0
3. npx tsc --noEmit : rc 0
4. npx eslint src/lib/stats/death-heatmap.ts src/lib/stats/death-heatmap.test.ts : rc 0
5. em dash (U+2014): 0 in both new files
6. git diff vs develop: exactly 3 files, lockfile NOT changed

Known baseline: a full parallel regression with 5 inherited failing test files (passing on a serial rerun), mandatory not to grow. Early commit at minute 5 to 10. Explicit push to the origin branch. Report: branch name, commit hash, gates output.
