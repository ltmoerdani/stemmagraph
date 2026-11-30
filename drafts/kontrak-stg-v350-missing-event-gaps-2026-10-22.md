# GOAL Contract v350-STG-MISSING-EVENT-GAPS phase i (pure, 22 Oct 2026, PM Ardi)

## Anchor and PM verification status (first-hand, wake-113)

- Anchor: `getMissingEventGaps(): array` in wt_statistic.php line 1114, delegating to `TreeHealthRepository::missingEventGaps()`. Anchor doc comment: Missing-event gap rates for BIRT / DEAT, each split into event missing and place missing rows, output tuples `{event, kind, value, total}` so the consumer renders its own labels.
- Anti-dup CLEAN first-hand: grep missing-event/missingEvent: NONE in src/ server/ origin/develop 6758a77; the only *gap* module is sibling-age-gap v344, different substance (age spacing between siblings, NOT data completeness).
- PM design decision: BIRT uses birthDate (a required String, but an empty string is allowed) and birthPlace (String?); DEAT uses deathDate (String?) and deathPlace does NOT exist in the schema, so DEAT only has the event dimension (place missing yields NONE counted as 0 and is still emitted so the output shape stays complete, consistent with the anchor emitting 4 rows).
- Branch base: origin/develop 6758a77 (v349 merged wake-113, origin AND github identical, verified by ls-remote).

## AC

1. EXACTLY 2 NEW files: `src/lib/stats/missing-event-gaps.ts` and `src/lib/stats/missing-event-gaps.test.ts`. Changing other files is FORBIDDEN, touching the lockfile is FORBIDDEN.
2. PURE module: no imports at all. Without I/O, Date, random; deterministic; the output order follows the input order.
3. Module API: `computeMissingEventGaps(records: PersonRecord[])` with `export interface PersonRecord { id: string; birthDate: string | null; birthPlace: string | null; deathDate: string | null }`.
4. Per BIRT event: total = the number of records (every record counts); eventMissing = records with a null birthDate OR an empty trimmed string; placeMissing = records with a null birthPlace OR an empty trimmed string. Per DEAT event: total = the number of records; eventMissing = deathDate null OR empty trimmed; placeMissing = 0 (the schema has NO deathPlace, the design is recorded).
5. Output `MissingEventGapsResult { rows: Array<{ event: 'BIRT'|'DEAT', kind: 'event'|'place', value: number, total: number }>, }` with EXACTLY 4 rows in fixed order: BIRT-event, BIRT-place, DEAT-event, DEAT-place. value = the missing count, total = the basis. A cohort with NONE is not dropped (the anchor always emits all four rows).
6. Strict indexed parsing, v349/v346 pattern (prefix missing-event-gaps): records not an array, entry not an object, id not a string/empty, birthDate/deathDate/birthPlace of a type other than string or null: THROWN as an indexed Error, NOT silently filtered.
7. Vitest, at least 15 cases, covering: empty records (4 rows, value 0, total 0); all complete; all empty; a mixed case counting correctly per event; a whitespace birthDate string = missing; a filled birthDate string = not missing; birthPlace null vs filled vs whitespace; DEAT placeMissing always 0 with the total followed; the fixed 4-row order; an empty id throws; a numeric birthDate throws; a boolean birthPlace throws; records not an array throws; entry not an object throws; determinism, same input same output.
8. Gates: npx vitest run missing-event-gaps (all passing), npx vitest run src/lib/genealogy (not regressed), npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, em dash 0.
9. Granular commits on branch `improve/stg-v350-missing-event-gaps`, the first commit before minute 10, push origin after each commit. Self-merging into develop is FORBIDDEN, touching main/staging is FORBIDDEN, QA R1 by PM once the push is stable.
