# CONTRACT V327-STG-REMARRIAGE-INTERVAL PHASE I (PM Ardi, 20 Oct 2026)

Item: pure remarriage interval module, months between the spouse death and the next marriage of the survivor, month bands.

## Anchor
- wt_statistic.php line 869 getRemarriageIntervalDistribution delegating to marriageRepository->remarriageIntervalDistribution(), doc comment: month bands from under 6 to 60+, months between spouse death and next marriage, a signal of the tahun duk cita (mourning year) convention.
- Not a duplicate of the v325 widowhood interval (spouse death up to the survivor death, NOT up to a remarriage).

## Scope (ADD-ONLY 2 new files)
1. `src/lib/stats/remarriage-interval.ts` pure module, no import other than the StdDate type; the v325 pattern may be redefined locally.
2. `src/lib/stats/remarriage-interval.test.ts` vitest, min 14 cases.

Touching other files is FORBIDDEN, changing the lockfile/package.json is forbidden.

## Input types (v325 pattern)
- `StdDate` identical to divorce-widowhood.ts: { dateKind: string, yearStart, monthStart, dayStart } each number | null.
- `RemarriageSpouseInput`: { id: string, sex: 'M' | 'F', deathDate: StdDate | null }.
- `RemarriageUnionInput`: { unionId: string, marriageDate: StdDate | null, spouses: RemarriageSpouseInput[] }.

## Behaviour specification
1. Full month bands: under 6, 6-11, 12-23, 24-35, 36-47, 48-59, 60+. Exact label strings: '<6', '6-11', '12-23', '24-35', '36-47', '48-59', '60+'.
2. Full months, tuple-based, between the DEAT of the u1 partner (the deceased) and the MARR of u2: months = (y2-y1)*12 + (m2-m1), minus 1 when d2 < d1 (the anniversary has not yet been reached), minimum 0. Floor, no other rounding.
3. Chain per person: collect the unions where the person is a spouse, only unions with an EXACT MARR, ordered by the tuple MARR date (tie: input order). For each consecutive pair of unions u1 then u2: survivor = the person; the condition is that the other spouse in u1 has an EXACT DEAT earlier than the MARR of u2.
4. A non-EXACT or null DEAT: the pair at u1 forms no interval (the chain still continues to u2 from the last valid union, meaning an interval is only formed between two consecutive valid unions of the person). When a union between two valid ones is invalid, the interval is still computed between the valid union before it and the valid union after it on the same person chain.
5. MARR of u2 at or before the DEAT of the u1 partner: counted in anomalies, kept out of the bands, does NOT break the chain.
6. Output `RemarriageIntervalPayload`: { bands: Array<{ band: string, count: number }> always 7 entries in contract order, survivorsTotal (number of valid intervals entering a band), anomalies, personsWithChains (number of unique persons holding at least one valid interval or anomaly) }.
7. Deterministic: no random, no Date, no I/O. A shuffled input order gives an identical result (aggregation per band key and person Set).
8. Empty input or NO chains: a zero result, without throwing.
9. Strict parser, v308-v326 pattern: a malformed payload THROWS Error with the field name, WITHOUT a silent filter in the parser.

## MANDATORY tests (minimum 14)
Empty; one union gives no chain; a normal chain in band 6-11; a chain in band 60+; two chains for different persons; a non-EXACT MARR drops out of the chain; a non-EXACT DEAT drops the condition; an anomaly (MARR before DEAT) counted; one person with two chains in a row; boundaries exactly 6 months enters 6-11 and exactly 60 months enters 60+; survivorsTotal and anomalies correct; personsWithChains; shuffled input order gives an identical result; a survivor without a next marriage gives NONE.

## Gates (mirror v324-v326)
- `npx vitest run src/lib/stats/remarriage-interval.test.ts` fully green.
- `npm run build` rc 0 (pure-core guard).
- `npx tsc --noEmit` rc 0.
- `npx eslint` over the 2-file scope, NO findings.
- Em dash 0 across the whole diff. NO commercial pattern. Lockfile NOT changed.

## Process
- Branch `improve/stg-v327-remarriage-interval` ALREADY exists on origin (contract as the first commit). USE this branch, do NOT create a new one.
- Sync first: `git fetch origin && git checkout improve/stg-v327-remarriage-interval && git merge origin/develop` when develop has moved.
- Early commit, target minute 5 to 10. Granular commits. Push every commit.
- SELF-MERGING into develop is FORBIDDEN. The consecutive violations v318 v319 v320 v325 are recorded in BOARD; the work is still adopted but the violations are recorded. Wait for the PM merge order.
- Report: branch name, commit hash, gates results, file names.
