# CONTRACT V345-STG-FIRST-CHILDREN-BY-MONTH PHASE I (2026-10-21)

Project: Stemmagraph. Branch: improve/stg-v345-first-children-by-month from origin/develop 829cdf2. PM Ardi wake-111.

## 1. Anchor

wt_statistic.php lines 1052 to 1059: getFirstChildrenByMonth(): array delegating to translateMonthKeys(childrenRepository->firstChildrenByMonth()). Official anchor doc comment: First-children by localised month name. Verified first-hand by PM wake-111 (sed over lines 1048 to 1062 plus translateMonthKeys line 1264: month abbreviation keys mapped to labels, an absent month zeroed via ?? 0).

## 2. Anti-dup

git grep firstChildrenByMonth / first-children: NONE on origin/develop src and server (first-hand 21 Oct). git log --all -- '*first-children*': NO commit has ever existed (the v342 incident lesson applied). births-by-month v339 differs in substance (all births, NOT the first child per family); divorces-by-month v341 is a different event; birth-heatmap is a different dimension. GOAL_HISTORY and drafts: NO v345.

## 3. Interface (module src/lib/stats/first-children-by-month.ts)

export interface FirstChildrenRecord { familyId: string; child: { id: string; birthDate: string } }
export interface FirstChildrenByMonthResult { firstChildrenByMonth: number[]; total: number; peakMonth: number | null; peakCount: number; familiesCounted: number }
export function computeFirstChildrenByMonth(records: unknown): FirstChildrenByMonthResult

Input records: an array of entries, ONE entry per child, carrying the familyId of the family of origin; the first-child selection is done BY THE MODULE (not the caller): inside each familyId, the first child = the EARLIEST birthDate (an ISO YYYY-MM-DD string sorts lexicographically correctly for 4-digit-year Gregorian dates); on an identical birthDate tie inside one family: take the first entry encountered, the rest are ignored without an error.

## 4. Semantics and strict parser

- records must be an array; each entry is an object { familyId: string; child: object { id: string; birthDate: string } }; a violation throws Error with a message starting 'first-children-by-month' naming the entry index.
- birthDate format must be YYYY-MM-DD, v339 pattern: a wrong format, month 00 or 13, a calendar-invalid day, a non-leap 29 Feb: throw indexed.
- firstChildrenByMonth: 12 numbers, index 0 = January to 11 = December, a month without a first child is 0 (mirroring translateMonthKeys ?? 0).
- total: the number of all counted first children = familiesCounted (one per family).
- peakMonth: the index of the month with the highest count, tie picks the smallest index, NULL when total is 0; peakCount is that month's count, 0 when total is 0 (v339 nullable pattern).
- familiesCounted: the number of unique familyIds contributing one first child.
- Deterministic: the result does not depend on the input order of records (the first child per family is chosen by a date comparator, NOT by arrival order, EXCEPT on an identical date tie which takes the first entry encountered, so order only affects which child id is selected, NOT the month distribution).
- No I/O, no Date.now, no random.

## 5. Vitest (src/lib/stats/first-children-by-month.test.ts)

Minimum 15 cases, MANDATORY to cover: the basic case of one family with one first child entering its birth month; multiple families accumulated; the second and third children are NOT counted (only the earliest); an identical birthDate tie in one family takes the first entry; an empty month is 0 and the array holds 12 slots; exact total and familiesCounted; the highest peakMonth with the smallest index on a tie; empty input: total 0, familiesCounted 0, peakMonth null, peakCount 0; shuffled records give an identical distribution; a non-array input throws; a non-object entry throws; a non-string familyId throws; a non-object child throws; a non-string id throws; a non-string birthDate throws; a wrong format throws; months 00 and 13 throw; a leap 29 Feb valid and a non-leap one throws; the message prefix via the regex /first-children-by-month/.

## 6. QA gate (identical to v341 v343 v344)

npm ci rc 0; npx vitest run on the test file, all pass; npm run build rc 0; npx tsc --noEmit rc 0; eslint on BOTH item files rc 0 (do NOT lint the whole repo); em dash 0; lockfile NOT changed; scope EXACTLY 2 new files plus the contract.

## 7. Boundaries

Merging into develop/main/staging yourself is FORBIDDEN. Forbidden to touch main or staging. Pure core without commercial code. Working branch: improve/stg-v345-first-children-by-month.
