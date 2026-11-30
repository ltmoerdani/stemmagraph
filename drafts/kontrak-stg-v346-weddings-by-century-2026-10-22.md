# CONTRACT V346-STG-WEDDINGS-BY-CENTURY PHASE I (2026-10-22)

Project: Stemmagraph. Branch: improve/stg-v346-weddings-by-century from origin/develop 16c3ec5. PM Ardi wake-112.

## 1. Anchor

The webtrees statistics series: marriage distribution per century (a per-century-period marriage analysis family, NOT a birth-cohort one). The queue position was verified by PM wake-112 from the remaining anchor inventory of wake-110 (endogamy, occupation-inheritance, missing-event-gaps, weddings-by-century, divorces-by-century, migration-flows); weddings-by-century was taken first as the simplest per-century event series, symmetric with the existing century modules.

## 2. Anti-dup

git grep weddings-by-century / weddingsByCentury / wedding: NO stats module on origin/develop src and server (first-hand 22 Oct; the only wedding in stats is upcoming-anniversaries, a different substance: anniversary reminders and upcoming anniversaries, NOT a per-century distribution). git log --all -- '*wedding*': NO stats module commit (the v342 incident lesson applied in full). avg-lifespan-sex-century and survival-cohort-century differ in substance (age, NOT marriage). GOAL_HISTORY: NO v346.

## 3. Interface (module src/lib/stats/weddings-by-century.ts)

export interface WeddingRecord { familyId: string; marriageDate: string | null }
export interface WeddingsByCenturyResult { centuries: { century: string; count: number }[]; total: number; undated: number }
export function computeWeddingsByCentury(records: unknown): WeddingsByCenturyResult

Input records: an array with ONE entry per family (familyId string, marriageDate YYYY-MM-DD, or null when the family has no verified marriage date). The century is computed from the marriage decade, floor(year/100)*100, label string '1500', '1600', etc., following the survival-cohort-century pattern (centuryStart string).

## 4. Semantics and strict parser

- records must be an array; each entry is an object { familyId: string; marriageDate: string | null }; a violation throws Error with a message starting 'weddings-by-century' naming the entry index.
- familyId must be a non-empty string, anything else throws indexed.
- marriageDate null is VALID: it enters the undated counter (mirroring the anchor dated-only pattern, which drops entries without a date); it does NOT throw.
- marriageDate string must be in YYYY-MM-DD format, v339/v344 pattern: month 1 to 12, a calendar-valid day including the leap 29 Feb, a non-leap 29 Feb throws, every throw indexed.
- marriageDate of another type (number, object, array): throw.
- A duplicate familyId across entries: EVERY entry is still counted (the anchor does not dedupe families), consistent with v344.
- centuries: an array ordered ASC by the numeric centuryStart; only centuries with count >= 1 appear (an empty cohort stays out of the output, v328 pattern); count is an integer >= 1.
- century label = String(centuryStart): '1500', '1600', etc.
- total = the sum of every century count; undated = the number of null marriageDates.
- Deterministic: accumulation in a map, the input order does not affect the output content, which is ordered ASC numerically anyway; NO randomness, NO system clock, no I/O.

## 5. Vitest (src/lib/stats/weddings-by-century.test.ts)

Minimum 15 cases, MANDATORY to cover: the basic single-century case; multiple centuries ordered ASC numerically (a shuffled input still yields ASC); a century without marriages does not appear; null enters undated and does not throw; exact total; exact undated; duplicate familyId all counted; label String(centuryStart); a family with marriageDate in 2000 enters century 2000 (floor 2000/100*100 = 2000); year 1999 enters 1900; empty input: empty centuries, total 0, undated 0; shuffled input gives an identical result; a non-array input throws; a non-object entry throws; a non-string familyId throws; an empty-string familyId throws; a wrong marriageDate type throws; a wrong format throws; months 00 and 13 throw; a leap 29 Feb valid and a non-leap one throws; the message prefix via the regex /weddings-by-century/.

## 6. QA gate (identical to v341 v343 v344 v345)

npm ci rc 0; npx vitest run on the test file, all pass; npm run build rc 0; npx tsc --noEmit rc 0; eslint on BOTH item files rc 0 (do NOT lint the whole repo); em dash 0; lockfile NOT changed; scope EXACTLY 2 new files plus the contract.

## 7. Boundaries

Merging into develop/main/staging yourself is FORBIDDEN. Forbidden to touch main or staging. Pure core without commercial code. Working branch: improve/stg-v346-weddings-by-century.
