import { describe, expect, it } from 'vitest';
import { computeBirthIntervals, summarizeIntervals } from './birth-interval';

describe('computeBirthIntervals', () => {
  it('3 children spaced 18 and 24 months yield 2 intervals sorted asc', () => {
    const result = computeBirthIntervals([
      { familyId: 'F1', childBirthDates: ['2020-01-01', '2021-07-01', '2023-07-01'] },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].familyId).toBe('F1');
    expect(result[0].childCount).toBe(3);
    expect(result[0].intervalCount).toBe(2);
    expect(result[0].intervalsDays).toEqual([547, 730]);
    expect(result[0].intervalsMonths).toEqual([18, 24]);
  });

  it('1 child yields empty intervals without throw', () => {
    const result = computeBirthIntervals([
      { familyId: 'F1', childBirthDates: ['2020-01-01'] },
    ]);
    expect(result[0].childCount).toBe(1);
    expect(result[0].intervalCount).toBe(0);
    expect(result[0].intervalsDays).toEqual([]);
    expect(result[0].intervalsMonths).toEqual([]);
  });

  it('0 children yield empty intervals without throw', () => {
    const result = computeBirthIntervals([
      { familyId: 'F2', childBirthDates: [] },
    ]);
    expect(result[0].childCount).toBe(0);
    expect(result[0].intervalCount).toBe(0);
    expect(result[0].intervalsDays).toEqual([]);
    expect(result[0].intervalsMonths).toEqual([]);
  });

  it('duplicate dates allowed with a 0 day interval', () => {
    const result = computeBirthIntervals([
      { familyId: 'F3', childBirthDates: ['2020-05-10', '2020-05-10'] },
    ]);
    expect(result[0].intervalCount).toBe(1);
    expect(result[0].intervalsDays).toEqual([0]);
    expect(result[0].intervalsMonths).toEqual([0]);
  });

  it('shuffled input dates re-sorted asc before computing', () => {
    const result = computeBirthIntervals([
      { familyId: 'F4', childBirthDates: ['2023-01-01', '2020-01-01', '2021-01-01', '2022-01-01'] },
    ]);
    expect(result[0].intervalsDays).toEqual([366, 365, 365]);
    expect(result[0].intervalsMonths).toEqual([12, 12, 12]);
  });

  it('an invalid date format throws an indexed birth-interval Error', () => {
    expect(() => computeBirthIntervals([
      { familyId: 'F5', childBirthDates: ['2020-1-01'] },
    ])).toThrowError(/birth-interval/);
  });

  it('31 Feb throws an Error', () => {
    expect(() => computeBirthIntervals([
      { familyId: 'F6', childBirthDates: ['2021-02-31'] },
    ])).toThrowError(/birth-interval/);
  });

  it('29 Feb in a leap year valid', () => {
    const result = computeBirthIntervals([
      { familyId: 'F7', childBirthDates: ['2019-02-28', '2020-02-29'] },
    ]);
    expect(result[0].intervalsDays).toEqual([366]);
    expect(result[0].intervalsMonths).toEqual([12]);
  });

  it('whole months anniversary reached: 1 Mar to 1 Mar next year = 12', () => {
    const result = computeBirthIntervals([
      { familyId: 'F8', childBirthDates: ['2021-03-01', '2022-03-01'] },
    ]);
    expect(result[0].intervalsMonths).toEqual([12]);
  });

  it('whole months with anniversary not reached: 1 Mar to 28 Feb = 11', () => {
    const result = computeBirthIntervals([
      { familyId: 'F9', childBirthDates: ['2021-03-01', '2022-02-28'] },
    ]);
    expect(result[0].intervalsMonths).toEqual([11]);
  });

  it('family output diurut by familyId localeCompare', () => {
    const result = computeBirthIntervals([
      { familyId: 'FB', childBirthDates: [] },
      { familyId: 'FA', childBirthDates: [] },
    ]);
    expect(result.map((r) => r.familyId)).toEqual(['FA', 'FB']);
  });

  it('wrong input structure: non-array families throws an Error', () => {
    expect(() => computeBirthIntervals('bukan-array' as unknown as [])).toThrowError(/birth-interval/);
  });

  it('wrong input structure: empty familyId throws an Error', () => {
    expect(() => computeBirthIntervals([
      { familyId: '', childBirthDates: [] },
    ])).toThrowError(/birth-interval/);
  });

  it('wrong input structure: non-string in childBirthDates throws an Error', () => {
    expect(() => computeBirthIntervals([
      { familyId: 'FC', childBirthDates: [20200101] as unknown as string[] },
    ])).toThrowError(/birth-interval/);
  });

  it('wrong input structure: a family element that is not an object throws an Error', () => {
    expect(() => computeBirthIntervals([42] as unknown as [])).toThrowError(/birth-interval/);
  });
});

describe('summarizeIntervals', () => {
  it('bucket size 12 yields buckets 0-11 and 12-23, only those with data', () => {
    const buckets = summarizeIntervals([0, 5, 11, 12, 23]);
    expect(buckets).toEqual([
      { bucketStart: 0, bucketEnd: 11, count: 3 },
      { bucketStart: 12, bucketEnd: 23, count: 2 },
    ]);
  });

  it('bucket size 6 splits correctly and stays sorted asc', () => {
    const buckets = summarizeIntervals([6, 0, 12, 5, 11], 6);
    expect(buckets).toEqual([
      { bucketStart: 0, bucketEnd: 5, count: 2 },
      { bucketStart: 6, bucketEnd: 11, count: 2 },
      { bucketStart: 12, bucketEnd: 17, count: 1 },
    ]);
  });

  it('empty input yields an empty array', () => {
    expect(summarizeIntervals([])).toEqual([]);
  });

  it('bucketSize 0, -1, and 2.5 throw an Error with index', () => {
    expect(() => summarizeIntervals([1], 0)).toThrowError(/birth-interval/);
    expect(() => summarizeIntervals([1], -1)).toThrowError(/birth-interval/);
    expect(() => summarizeIntervals([1], 2.5)).toThrowError(/birth-interval/);
  });

  it('non-string in intervalsMonths throws an Error', () => {
    expect(() => summarizeIntervals(['3'] as unknown as number[])).toThrowError(/birth-interval/);
  });

  it('non-integer or negative in intervalsMonths throws an Error', () => {
    expect(() => summarizeIntervals([1.5])).toThrowError(/birth-interval/);
    expect(() => summarizeIntervals([-2])).toThrowError(/birth-interval/);
  });
});
