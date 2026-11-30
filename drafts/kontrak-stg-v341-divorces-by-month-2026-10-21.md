# CONTRACT STG V341: DIVORCES-BY-MONTH (PHASE I)

Date: 2026-10-21. Author: Ardi (pm). Status: LOCKED, ready for fullstack execution (Raka).

## 1. Identity
- Item: v341 divorces-by-month, phase I (pure module + test).
- Project: Stemmagraph. Branch: improve/stg-v341-divorces-by-month (FROM develop, already created by PM).
- Inline: VISION-stemmagraph (genealogy statistics, pure-core).

## 2. First-hand anchor (wt_statistic.php line 923)
- getDivorcesByMonth(): translateMonthKeys(divorceRepository->divorcesByMonth()).
- Semantics: divorces grouped per month 1 to 12 (January to December), from dated entries only (dated-only).

## 3. Module contract (src/lib/stats/divorces-by-month.ts)
- Export: computeDivorcesByMonth(entries: unknown): DivorcesByMonthResult.
- Input: an array of entries { personId: string, divorceDate: string } with divorceDate in YYYY-MM-DD format.
- Output: { months: number[12] (index 0 = January to 11 = December, non-negative integers), total: number, peakMonth: number | null, peakCount: number | null }.
  - peakMonth is 1-based (1 to 12) to stay consistent with the v339 births-by-month contract, nullable when total is 0.
  - peak tie picks the smallest month.
  - accumulation per month index so input order does not affect the result.

## 4. Strict parser (indexed, divorces-by-month prefix)
Pattern exactly as v339:
1. input is not an array.
2. entry is not an object (null included).
3. personId missing or not a string.
4. divorceDate missing or not a string.
5. a format other than YYYY-MM-DD, a month outside 01 to 12, or a calendar-invalid date (including 29 Feb in a non-leap year).
Throw messages start with 'divorces-by-month' and name the entry index where relevant.

## 5. Vitest (src/lib/stats/divorces-by-month.test.ts)
Minimum 15 cases, MANDATORY to cover:
- basic 12-month distribution; multi-entry accumulation; shuffled input order gives an identical result; exact total; peakMonth tie picks the smallest index; peak null when total is 0; empty input; all five throw shapes; months 00 and 13 throw; a calendar-invalid date throws; a leap 29 Feb valid; the throw message prefix via regex.

## 6. QA gate (identical to v339)
- npm ci rc 0; npx vitest run on the test file (all pass); npm run build rc 0; npx tsc --noEmit rc 0; eslint on BOTH item files rc 0 (do NOT lint the whole repo); em dash 0; lockfile NOT changed; scope EXACTLY 2 new files + this contract file.

## 7. Boundaries
- Merging into develop/main/staging yourself is FORBIDDEN.
- Forbidden to touch main or staging.
- No commercial code (pure core).
