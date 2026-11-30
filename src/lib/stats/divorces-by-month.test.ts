import { describe, it, expect } from 'vitest';
import { computeDivorcesByMonth } from './divorces-by-month';

describe('computeDivorcesByMonth', () => {
  it('1. computes the basic 12 month distribution and accumulates multiple entries', () => {
    const data = [
      { personId: 'p1', divorceDate: '2020-01-15' },
      { personId: 'p2', divorceDate: '2020-01-20' },
      { personId: 'p3', divorceDate: '2020-02-10' },
      { personId: 'p4', divorceDate: '2020-03-05' },
      { personId: 'p5', divorceDate: '2020-04-12' },
      { personId: 'p6', divorceDate: '2020-05-22' },
      { personId: 'p7', divorceDate: '2020-06-30' },
      { personId: 'p8', divorceDate: '2020-07-01' },
      { personId: 'p9', divorceDate: '2020-08-15' },
      { personId: 'p10', divorceDate: '2020-09-18' },
      { personId: 'p11', divorceDate: '2020-10-25' },
      { personId: 'p12', divorceDate: '2020-11-11' },
      { personId: 'p13', divorceDate: '2020-12-31' }
    ];
    const res = computeDivorcesByMonth(data);
    expect(res.total).toBe(13);
    expect(res.months[0]).toBe(2);
    expect(res.peakMonth).toBe(1);
    expect(res.peakCount).toBe(2);
  });

  it('2. shuffled input order produces an identical result', () => {
    const data1 = [
      { personId: 'p1', divorceDate: '2020-05-01' },
      { personId: 'p2', divorceDate: '2020-05-02' },
      { personId: 'p3', divorceDate: '2020-08-10' }
    ];
    const data2 = [
      { personId: 'p3', divorceDate: '2020-08-10' },
      { personId: 'p1', divorceDate: '2020-05-01' },
      { personId: 'p2', divorceDate: '2020-05-02' }
    ];
    expect(computeDivorcesByMonth(data1)).toEqual(computeDivorcesByMonth(data2));
  });

  it('3. peakMonth picks the smallest month when a count tie occurs', () => {
    const data = [
      { personId: 'p1', divorceDate: '2020-07-01' },
      { personId: 'p2', divorceDate: '2020-03-01' }
    ];
    const res = computeDivorcesByMonth(data);
    expect(res.peakMonth).toBe(3);
    expect(res.peakCount).toBe(1);
  });

  it('4. returns an empty or null value when the total is 0', () => {
    const res = computeDivorcesByMonth([]);
    expect(res.total).toBe(0);
    expect(res.months).toEqual(new Array(12).fill(0));
    expect(res.peakMonth).toBeNull();
    expect(res.peakCount).toBeNull();
  });

  it('5. accepts 29 February in a leap year', () => {
    const data = [{ personId: 'p1', divorceDate: '2020-02-29' }];
    const res = computeDivorcesByMonth(data);
    expect(res.months[1]).toBe(1);
  });

  it('6. throws when input is not an array', () => {
    expect(() => computeDivorcesByMonth(null)).toThrow(/divorces-by-month/);
    expect(() => computeDivorcesByMonth({})).toThrow(/divorces-by-month/);
  });

  it('7. throws when an entry is not an object', () => {
    expect(() => computeDivorcesByMonth(['invalid'])).toThrow(/divorces-by-month/);
  });

  it('8. throws when personId is missing or not a string', () => {
    expect(() => computeDivorcesByMonth([{ divorceDate: '2020-01-01' }])).toThrow(/divorces-by-month/);
  });

  it('9. throws when divorceDate is missing or not a string', () => {
    expect(() => computeDivorcesByMonth([{ personId: 'p1' }])).toThrow(/divorces-by-month/);
  });

  it('10. throws when the divorceDate format is wrong or the date is invalid on the calendar', () => {
    expect(() => computeDivorcesByMonth([{ personId: 'p1', divorceDate: '2020/01/01' }])).toThrow(/divorces-by-month/);
    expect(() => computeDivorcesByMonth([{ personId: 'p1', divorceDate: '2020-00-01' }])).toThrow(/divorces-by-month/);
    expect(() => computeDivorcesByMonth([{ personId: 'p1', divorceDate: '2020-13-01' }])).toThrow(/divorces-by-month/);
    expect(() => computeDivorcesByMonth([{ personId: 'p1', divorceDate: '2021-02-29' }])).toThrow(/divorces-by-month/);
  });
});
