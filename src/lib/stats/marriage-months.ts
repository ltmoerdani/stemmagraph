/**
 * Marriage months (v283 phase i): pure module for computing the
 * first-marriage month distribution per person, pillar 2 of
 * VISION-stemmagraph. No server/ imports, no prisma, no fetch, no network.
 *
 * Semantics (firm contract v283, 18 Oct 2026, webtrees anchor
 * countFirstMarriagesByMonth):
 *   A pair is valid when monthStart is an integer 1 to 12, whatever the
 *   dateKind. Non-EXACT (ABT, EST, RANGE) with a filled month STILL counts;
 *   this is deliberately different from v280 which requires EXACT, consistent
 *   with the webtrees anchor d_julianday2. Year-only (monthStart null) fails
 *   the filter.
 *   Valid candidates are ordered deterministically: yearStart asc, monthStart
 *   asc, dayStart asc with null treated as 0, tie pairId ascending.
 *   Greedy dedupe per person: a pair enters the count only when spouseAId AND
 *   spouseBId have never been a member of a pair accepted earlier (the seen
 *   array is filled when a pair is accepted, webtrees anchor semantics).
 *   marriageCount = number of pairs accepted; excludedCount = number of pairs
 *   failing the month filter. A valid pair rejected by dedupe does not enter
 *   excludedCount.
 *
 * Deterministic: input order does not change the result.
 */

export interface MarriagePairInput {
  pairId: string;
  spouseAId: string;
  spouseBId: string;
  dateKind: string;
  yearStart: number | null;
  monthStart: number | null;
  dayStart: number | null;
}

export interface MarriageMonthsResult {
  countsByMonth: Record<string, number>;
  marriageCount: number;
  excludedCount: number;
}

/** GEDCOM month codes in January to December order; the output key set stays 12. */
const MONTH_CODES = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

/** Date component sort value: null is treated as 0 (earliest). */
function datePart(v: number | null): number {
  return v === null ? 0 : v;
}

/** Valid when monthStart is an integer in the range 1 to 12. */
function isValidMonth(p: MarriagePairInput): boolean {
  return (
    p.monthStart !== null &&
    Number.isInteger(p.monthStart) &&
    p.monthStart >= 1 &&
    p.monthStart <= 12
  );
}

export function computeMarriageMonths(
  pairs: MarriagePairInput[]
): MarriageMonthsResult {
  const countsByMonth: Record<string, number> = {};
  for (const code of MONTH_CODES) {
    countsByMonth[code] = 0;
  }

  const valid = pairs.filter((p) => isValidMonth(p));
  const excludedCount = pairs.length - valid.length;

  // Canonical order of valid candidates; the final tie is pairId ascending.
  const sorted = [...valid].sort((a, b) => {
    const ya = datePart(a.yearStart);
    const yb = datePart(b.yearStart);
    if (ya !== yb) {
      return ya - yb;
    }
    const ma = datePart(a.monthStart as number);
    const mb = datePart(b.monthStart as number);
    if (ma !== mb) {
      return ma - mb;
    }
    const da = datePart(a.dayStart);
    const db = datePart(b.dayStart);
    if (da !== db) {
      return da - db;
    }
    if (a.pairId !== b.pairId) {
      return a.pairId < b.pairId ? -1 : 1;
    }
    return 0;
  });

  // Greedy dedupe: once a person is counted as married, they enter no other pair.
  const seen = new Set<string>();
  let marriageCount = 0;
  for (const p of sorted) {
    if (seen.has(p.spouseAId) || seen.has(p.spouseBId)) {
      continue;
    }
    seen.add(p.spouseAId);
    seen.add(p.spouseBId);
    const monthIndex = (p.monthStart as number) - 1;
    countsByMonth[MONTH_CODES[monthIndex]] += 1;
    marriageCount += 1;
  }

  return { countsByMonth, marriageCount, excludedCount };
}
