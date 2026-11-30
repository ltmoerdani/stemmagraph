/**
 * Dedicated test v283 phase i: computeMarriageMonths
 * (src/lib/stats/marriage-months.ts). Test-only, pure: no DB, no
 * network, no real clock.
 *
 * 14 firm contract cases v283 (18 Oct 2026): empty; one January couple;
 * 12 full months, each bucket 1; a person in two FAMs counted once in the
 * earliest month; year-only dropped; MARR without a month dropped; ABT with a
 * month included; RANGE with a month included; two couples of the same person,
 * one included and one dropped; the second couple dropped because one person
 * already married earlier; monthStart 13 and 0 dropped; fractional monthStart
 * dropped; shuffled input order identical plus a deterministic pairId tie; empty
 * dateKind with a month included. */
import { describe, expect, it } from 'vitest';
import {
  computeMarriageMonths,
  type MarriagePairInput,
} from './marriage-months';

const ALL_MONTHS = [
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
];

function pair(
  pairId: string,
  spouseAId: string,
  spouseBId: string,
  dateKind: string,
  yearStart: number | null,
  monthStart: number | null,
  dayStart: number | null
): MarriagePairInput {
  return {
    pairId,
    spouseAId,
    spouseBId,
    dateKind,
    yearStart,
    monthStart,
    dayStart,
  };
}

function zeroCounts(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of ALL_MONTHS) {
    out[m] = 0;
  }
  return out;
}

describe('v283 computeMarriageMonths phase i', () => {
  it('case 1: empty input, all 12 keys present with value 0', () => {
    const r = computeMarriageMonths([]);
    expect(Object.keys(r.countsByMonth)).toEqual(ALL_MONTHS);
    expect(r.countsByMonth).toEqual(zeroCounts());
    expect(r.marriageCount).toBe(0);
    expect(r.excludedCount).toBe(0);
  });

  it('case 2: one January couple lands in bucket JAN', () => {
    const r = computeMarriageMonths([
      pair('p1', 'A', 'B', 'EXACT', 1900, 1, 15),
    ]);
    const expected = zeroCounts();
    expected.JAN = 1;
    expect(r.countsByMonth).toEqual(expected);
    expect(r.marriageCount).toBe(1);
    expect(r.excludedCount).toBe(0);
  });

  it('case 3: 12 couples one per month, each bucket exactly 1', () => {
    const pairs: MarriagePairInput[] = [];
    for (let i = 1; i <= 12; i += 1) {
      pairs.push(
        pair(
          'p' + i,
          'ga' + i,
          'gb' + i,
          'EXACT',
          1880 + i,
          i,
          i
        )
      );
    }
    const r = computeMarriageMonths(pairs);
    const expected = zeroCounts();
    for (const m of ALL_MONTHS) {
      expected[m] = 1;
    }
    expect(r.countsByMonth).toEqual(expected);
    expect(r.marriageCount).toBe(12);
    expect(r.excludedCount).toBe(0);
  });

  it('case 4: a person married in two FAMs counted once in the earliest month', () => {
    // f1 appears first in the input, but f2 (1890) is earlier by date.
    const r = computeMarriageMonths([
      pair('f1', 'A', 'B', 'EXACT', 1900, 5, 10),
      pair('f2', 'A', 'C', 'EXACT', 1890, 1, 20),
    ]);
    const expected = zeroCounts();
    expected.JAN = 1;
    expect(r.countsByMonth).toEqual(expected);
    expect(r.countsByMonth.MAY).toBe(0);
    expect(r.marriageCount).toBe(1);
    expect(r.excludedCount).toBe(0);
  });

  it('case 5: year-only (monthStart null) dropped, excludedCount rises', () => {
    const r = computeMarriageMonths([
      pair('p1', 'A', 'B', 'EXACT', 1888, null, null),
    ]);
    expect(r.countsByMonth).toEqual(zeroCounts());
    expect(r.marriageCount).toBe(0);
    expect(r.excludedCount).toBe(1);
  });

  it('case 6: MARR with monthStart null dropped', () => {
    const r = computeMarriageMonths([
      pair('p1', 'A', 'B', 'MARR', 1871, null, 10),
    ]);
    expect(r.marriageCount).toBe(0);
    expect(r.excludedCount).toBe(1);
  });

  it('case 7: ABT with a month filled enters that month bucket', () => {
    const r = computeMarriageMonths([
      pair('p1', 'A', 'B', 'ABT', 1902, 7, null),
    ]);
    const expected = zeroCounts();
    expected.JUL = 1;
    expect(r.countsByMonth).toEqual(expected);
    expect(r.marriageCount).toBe(1);
    expect(r.excludedCount).toBe(0);
  });

  it('case 8: RANGE with a month filled enters that month bucket', () => {
    const r = computeMarriageMonths([
      pair('p1', 'A', 'B', 'RANGE', 1899, 11, null),
    ]);
    const expected = zeroCounts();
    expected.NOV = 1;
    expect(r.countsByMonth).toEqual(expected);
    expect(r.marriageCount).toBe(1);
  });

  it('case 9: two couples of the exact same person, one included one dropped', () => {
    // Identical dates, the tie broken by ascending pairId: t-a wins, t-b dropped.
    const r = computeMarriageMonths([
      pair('t-b', 'A', 'B', 'EXACT', 1900, 3, 5),
      pair('t-a', 'A', 'B', 'EXACT', 1900, 3, 5),
    ]);
    const expected = zeroCounts();
    expected.MAR = 1;
    expect(r.countsByMonth).toEqual(expected);
    expect(r.marriageCount).toBe(1);
    expect(r.excludedCount).toBe(0);
  });

  it('case 10: the second couple dropped because one person already married earlier', () => {
    const r = computeMarriageMonths([
      pair('m1', 'A', 'B', 'EXACT', 1890, 2, 1),
      pair('m2', 'C', 'A', 'EXACT', 1895, 9, 30),
    ]);
    const expected = zeroCounts();
    expected.FEB = 1;
    expect(r.countsByMonth).toEqual(expected);
    expect(r.countsByMonth.SEP).toBe(0);
    expect(r.marriageCount).toBe(1);
    expect(r.excludedCount).toBe(0);
  });

  it('case 11: monthStart 13 and 0 dropped by the filter', () => {
    const r = computeMarriageMonths([
      pair('p1', 'A', 'B', 'EXACT', 1901, 13, 1),
      pair('p2', 'C', 'D', 'EXACT', 1902, 0, 1),
    ]);
    expect(r.countsByMonth).toEqual(zeroCounts());
    expect(r.marriageCount).toBe(0);
    expect(r.excludedCount).toBe(2);
  });

  it('case 12: fractional monthStart dropped, only integers 1 to 12 valid', () => {
    const r = computeMarriageMonths([
      pair('p1', 'A', 'B', 'EXACT', 1903, 6.5, 1),
      pair('p2', 'C', 'D', 'EXACT', 1904, 6, 1),
    ]);
    const expected = zeroCounts();
    expected.JUN = 1;
    expect(r.countsByMonth).toEqual(expected);
    expect(r.marriageCount).toBe(1);
    expect(r.excludedCount).toBe(1);
  });

  it('case 13: shuffled input order identical to sorted input, pairId tie deterministic', () => {
    const base: MarriagePairInput[] = [
      pair('d01', 'A', 'B', 'EXACT', 1900, 3, 5),
      pair('d02', 'C', 'D', 'ABT', 1900, 3, null),
      pair('t-a', 'E', 'F', 'EXACT', 1901, 7, 1),
      pair('t-b', 'E', 'F', 'EXACT', 1901, 7, 1),
      pair('t-c', 'G', 'E', 'EST', 1899, 12, 25),
      pair('t-d', 'H', 'I', '', 1902, 13, 1),
      pair('t-e', 'J', 'K', 'MARR', null, null, null),
    ];
    const expected = zeroCounts();
    expected.MAR = 2;
    expected.DEC = 1;
    // t-c (1899) arrives first so E is already seen; t-a and t-b dropped by dedupe.
    const expectedMain = {
      countsByMonth: expected,
      marriageCount: 3,
      excludedCount: 2,
    };
    const sorted = computeMarriageMonths(base);
    const reversed = computeMarriageMonths([...base].reverse());
    const rotated = computeMarriageMonths([
      ...base.slice(3),
      ...base.slice(0, 3),
    ]);
    expect(sorted).toEqual(expectedMain);
    expect(reversed).toEqual(expectedMain);
    expect(rotated).toEqual(expectedMain);
  });

  it('case 14: empty dateKind does not forbid, a filled month still counts', () => {
    const r = computeMarriageMonths([pair('p1', 'A', 'B', '', 1905, 4, 2)]);
    const expected = zeroCounts();
    expected.APR = 1;
    expect(r.countsByMonth).toEqual(expected);
    expect(r.marriageCount).toBe(1);
    expect(r.excludedCount).toBe(0);
  });
});
