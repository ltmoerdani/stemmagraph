# GOAL Contract v351-STG-MIGRATION-FLOWS phase i (pure, 22 Oct 2026, PM Ardi)

## Anchor and PM verification status (first-hand, wake-113)

- Anchor: `getMigrationFlows(int $topLinks): SankeyFlowsPayload` in wt_statistic.php line 1228, delegating to `MigrationRepository::flowsByCountry($topLinks)`. Anchor doc comment: birth-to-death country migration flows ready for the Sankey diagram on the Places tab, same-country paths DROPPED (no movement), only the top-N weighted links returned.
- Anti-dup CLEAN first-hand: grep migration-flow/migrationFlow/flowsByCountry: NONE in src/ server/ origin/develop 9c08732; migration-distance v319 differs in substance (haversine on coordinates, NOT country flows).
- Country pattern: last comma token, trim, lowercase, verified first-hand in births-by-country.ts extractCountry (mirror of v336/v338).
- Branch base: origin/develop 9c08732 (v350 merged wake-113, origin AND github identical, verified by ls-remote).

## AC

1. EXACTLY 2 NEW files: `src/lib/stats/migration-flows.ts` and `src/lib/stats/migration-flows.test.ts`. Changing other files is FORBIDDEN, touching the lockfile is FORBIDDEN.
2. PURE module: no imports at all. Without I/O, Date, random; deterministic.
3. Module API: `computeMigrationFlows(records: MigrationRecord[], options: { topLinks: number })` with `export interface MigrationRecord { id: string; birthPlace: string | null; deathPlace: string | null }`.
4. Country: extractCountry, v336 pattern (the last token after a comma when a comma exists, the whole string otherwise; trim + lowercase). When birthPlace or deathPlace is null OR empty after trim OR the resulting country string is empty: the record is excluded from flows (no throw) and counted in excluded.
5. Same-country pairs (source === target after normalization): DROPPED per the anchor, counted in droppedSameCountry. Cross-country pairs are weight-aggregated: value = the number of records per (source, target) pair.
6. topLinks must be an integer >= 1 (0, negative, fractional, NaN, not a number: throw). Sort by value DESC, tie source ASC then target ASC, take the first topLinks.
7. Output `MigrationFlowsResult { links: Array<{ source: string; target: string; value: number }>, totalPersons: number, withBothCountries: number, droppedSameCountry: number }`. Empty valid records: empty links without throw.
8. Strict indexed parsing, v350/v349 pattern (prefix migration-flows): records not an array, entry not an object, id not a string/empty, birthPlace/deathPlace of a type other than string or null: THROWN as an indexed Error.
9. Vitest, at least 16 cases, covering: empty; one cross-country flow; weight aggregation of two records with the same pair; same-country dropped and counted; excluded on a null birthPlace; excluded on a null deathPlace; excluded on an empty string; country from the last comma token (city, country); no comma uses the whole string; case-fold lowercase merging variants; topLinks truncating the value desc order; a value tie ordered by source then target; topLinks 0 throws; topLinks 1.5 throws; an empty id throws; a numeric birthPlace throws; determinism.
10. Gates: npx vitest run migration-flows (all passing), npx vitest run src/lib/genealogy (not regressed), npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, em dash 0.
11. Granular commits on branch `improve/stg-v351-migration-flows`, the first commit before minute 10, push origin after each commit. Self-merging into develop is FORBIDDEN, touching main/staging is FORBIDDEN, QA R1 by PM once the push is stable.
