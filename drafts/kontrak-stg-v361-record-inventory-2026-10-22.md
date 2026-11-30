# GOAL Contract v361-STG-RECORD-INVENTORY phase i (pure, 22 Oct 2026, PM Ardi)

## Anchor and PM verification status (first-hand, wake-125)

- Anchor: wt_statistic.php line 614 getRecordInventory(): the record-type inventory of the Tree-health tab, core person/family record counts versus each enrichment type (sources, media, shared notes, repositories, shared locations), plus enrichment density per 100 individuals, a signal of a bare tree versus a well-sourced tree. Anchor repo: a first-hand copy of wt_statistic.php in the PM workspace.
- Anti-dup CLEAN first-hand wake-125: grep recordInventory / record-inventory: NONE in src/ server/, NONE in the repo drafts/; no record inventory module in src/lib/stats/ (68 modules inventoried after v360). tree-health.ts in src/lib/genealogy measures tree health on other dimensions, NOT a record type inventory.
- Branch base: origin/develop 4b8ed20 (v360 merged wake-125, origin AND github identical, verified).

## AC
## AC
1. EXACTLY 2 NEW files: src/lib/stats/record-inventory.ts and src/lib/stats/record-inventory.test.ts. Other files must not be changed, the lockfile must not be touched.
1. EXACTLY 2 NEW files: src/lib/stats/record-inventory.ts and src/lib/stats/record-inventory.test.ts. Changing other files is FORBIDDEN, touching the lockfile is FORBIDDEN.
3. Module API: computeRecordInventory(entries: { recordId: string; kind: RecordKind }[]): RecordInventoryResult with RecordKind = person | family | source | media | note | repository | location. Output fields in fixed order: { persons, families, core, sources, media, notes, repositories, locations, enrichment, total, densityPer100 }. core = persons + families; enrichment = sources + media + notes + repositories + locations; total = the input length.
4. densityPer100 = enrichment / persons * 100 rounded to 1 decimal (standard toFixed rounding semantics via Math.round(enrichment * 1000 / persons) / 10); persons = 0 yields null (undefined without individuals, documented in the header).
5. Strict parsing (prefix record-inventory, v360 pattern): entries not an array, entry not an object, recordId not a string or an empty string, kind not one of the 7 enum values: THROWN as an indexed Error, NOT silently filtered. A duplicate recordId is VALID and still counted per entry (the inventory counts records per input entry; document it in the header).
6. The output does NOT depend on the input order: only per-category counts, no list sorting (the field order stays per AC 3). The test must prove that two different input orders yield an identical object.
7. Vitest, at least 14 cases, covering: a mix of all 7 kinds at once with correct counts; core = persons + families; enrichment = the sum of the 5 categories; normal density with 1-decimal rounding (example 3 enrichment over 7 persons = 42.9); persons 0 with positive enrichment yields a null density; empty input yields all counts 0 and a null density; total = core + enrichment; an unknown kind throws; a non-string kind throws; an empty recordId throws; a non-string recordId throws; entry not an object throws; entries not an array throws; determinism, two input orders give an identical result.
8. Gates: npx vitest run record-inventory (new file, all passing), npx vitest run src/lib/genealogy (baseline not regressed), npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, pure-core guard passing (prebuild), em dash 0 in both files.
9. Granular commits on branch improve/stg-v361-record-inventory, the first commit before minute 10, push origin after each commit. Self-merging into develop is FORBIDDEN, touching main/staging is FORBIDDEN, QA R1 by PM once the push is stable.

## Vision item

Stemmagraph family statistics pillar (series v308-v360, a derivative of the GOAL family demography statistics pipeline), inline with VISION-stemmagraph. Does not touch Zertifico.
