# LOCKED CONTRACT v289-STG-FAMILY-SIZE-ADAPTER (phase iii a)

PM Ardi, 18 Oct 2026, em dash 0. Item: client adapter layer for the family-size endpoint, phase ii (merged 8f393aa). Pattern exactly as the v285 generations adapter (merged 670bc73).

## PM decisions

- New DTO FamilySizeStatsDto: average number|null, median number|null, max number, distribution {zero, oneToTwo, threeToFour, fivePlus}, familyCount, excludedCount.
- Method getFamilySizeStats(treeId) on the existing StatsApi (types.ts interface + rest.adapter.ts routing only, no local catch, errors propagate following the v285 pattern).
- URL path /trees/${encoded treeId}/stats/family-size, no query.
- Number formatting is NOT part of the adapter (1 decimal decided by the phase i module, display lands in phase iii b). Sena's draft correction to 2 decimals (webtrees) is REJECTED for phase i consistency.
- index.ts NOT touched (getStatsApi() already exposes StatsApi).

## Scope EXACTLY 3 files, ADD-ONLY

1. src/lib/adapters/types.ts: FamilySizeStatsDto + the method on the StatsApi interface, without changing any other existing line.
2. src/lib/adapters/rest.adapter.ts: one routing method only.
3. src/lib/adapters/family-size-api.test.ts NEW, min 8 cases, harness following generations-api.test.ts (fetch stub): payload intact, URL exactly without query, special characters in treeId encoded, network error propagates, 401 403 404 surface as AdapterError statusCode, null average/median passed through intact, extra fields passed through unsanitized.

## Gates

npm run build rc 0 BEFORE vitest, dedicated min 8/8, genealogy folder 2049/2049 with no regression, tsc rc 0, eslint delta rc 0, em dash 0 in the delta, name-only scope EXACTLY 3 files, touching index.ts, the server, schema, the lockfile or UI is FORBIDDEN. Self-merge is FORBIDDEN. QA R1 by PM once the push is stable, or the 75-minute salvage threshold.
