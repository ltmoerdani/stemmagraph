/**
 * Test v322 phase i: mean age at death per sex per birth century.
 * Cases follow the contract list: century boundary, MIN_SAMPLES guard,
 * round to 1 decimal, sex columns, invalid and excludedUnknown counters,
 * strict parser with field names and index, determinism, payload
 * intact on empty input.
 */

import { describe, it, expect } from 'vitest';
import {
  MIN_SAMPLES,
  parseLifespanEntries,
  computeAvgLifespanBySexCentury,
  type LifespanEntry,
} from './avg-lifespan-sex-century';

function entries(n: number): LifespanEntry[] {
  return Array.from({ length: n }, () => ({
    sex: 'F' as const,
    birthYear: 1850,
    deathYear: 1900,
  }));
}

function sameSex(n: number, sex: 'M' | 'F', birth: number, death: number): LifespanEntry[] {
  return Array.from({ length: n }, () => ({ sex, birthYear: birth, deathYear: death }));
}

describe('MIN_SAMPLES', () => {
  it('the value is 10 per contract and exported as a const', () => {
    expect(MIN_SAMPLES).toBe(10);
  });
});

describe('computeAvgLifespanBySexCentury', () => {
  it('age 0 (deathYear == birthYear) counted as valid', () => {
    const payload = computeAvgLifespanBySexCentury(sameSex(10, 'F', 1900, 1900));
    expect(payload.validLifespans).toBe(10);
    expect(payload.invalidLifespans).toBe(0);
    expect(payload.matrix[0][0]).toBe(0);
  });

  it('century boundary: 1899 goes to 1800-1899, 1900 goes to 1900-1999', () => {
    const payload = computeAvgLifespanBySexCentury([
      ...sameSex(10, 'F', 1899, 1950),
      ...sameSex(10, 'M', 1900, 1950),
    ]);
    expect(payload.centuries.map((c) => c.label)).toEqual(['1800-1899', '1900-1999']);
    expect(payload.matrix[0][0]).toBe(51);
    expect(payload.matrix[1][1]).toBe(50);
  });

  it('boundary 1800: floor yields start 1800, label 1800-1899', () => {
    const payload = computeAvgLifespanBySexCentury(sameSex(10, 'F', 1800, 1860));
    expect(payload.centuries).toEqual([{ start: 1800, label: '1800-1899' }]);
  });

  it('guard: a cell with 9 samples returns null, sampleSizes stays 9', () => {
    const payload = computeAvgLifespanBySexCentury(entries(9));
    expect(payload.matrix[0]).toEqual([null, null]);
    expect(payload.sampleSizes[0]).toEqual([9, 0]);
    expect(payload.validLifespans).toBe(9);
  });

  it('guard: a cell with 10 samples returns the mean', () => {
    const payload = computeAvgLifespanBySexCentury(entries(10));
    expect(payload.matrix[0][0]).toBe(50);
    expect(payload.matrix[0][1]).toBeNull();
  });

  it('mean rounded to 1 decimal: 10 samples totalling 805 become 80.5', () => {
    const list: LifespanEntry[] = [];
    for (let i = 0; i < 10; i += 1) {
      const death = i < 5 ? 1930 : 1931;
      list.push({ sex: 'M', birthYear: 1850, deathYear: death });
    }
    const payload = computeAvgLifespanBySexCentury(list);
    expect(payload.matrix[0][1]).toBe(80.5);
  });

  it('sex F enters column index 0, sex M column index 1', () => {
    const payload = computeAvgLifespanBySexCentury([
      ...sameSex(10, 'F', 1850, 1910),
      ...sameSex(10, 'M', 1850, 1900),
    ]);
    expect(payload.matrix[0][0]).toBe(60);
    expect(payload.matrix[0][1]).toBe(50);
    expect(payload.sampleSizes[0]).toEqual([10, 10]);
  });

  it('unknown sex U and null go to excludedUnknown, they never enter a cell', () => {
    const list: LifespanEntry[] = [
      ...entries(10),
      { sex: 'U', birthYear: 1850, deathYear: 1900 },
      { sex: null, birthYear: 1850, deathYear: 1900 },
    ];
    const payload = computeAvgLifespanBySexCentury(list);
    expect(payload.excludedUnknown).toBe(2);
    expect(payload.validLifespans).toBe(10);
    expect(payload.sampleSizes[0][0]).toBe(10);
    expect(payload.matrix[0][1]).toBeNull();
  });

  it('negative age (deathYear < birthYear) goes to invalidLifespans', () => {
    const list: LifespanEntry[] = [
      ...entries(10),
      { sex: 'M', birthYear: 1900, deathYear: 1899 },
    ];
    const payload = computeAvgLifespanBySexCentury(list);
    expect(payload.invalidLifespans).toBe(1);
    expect(payload.validLifespans).toBe(10);
  });

  it('birthYear 0 (BCE guard) goes to invalidLifespans', () => {
    const payload = computeAvgLifespanBySexCentury([
      { sex: 'M', birthYear: 0, deathYear: 50 },
    ]);
    expect(payload.invalidLifespans).toBe(1);
    expect(payload.validLifespans).toBe(0);
  });

  it('negative birthYear goes to invalidLifespans', () => {
    const payload = computeAvgLifespanBySexCentury([
      { sex: 'F', birthYear: -50, deathYear: 10 },
    ]);
    expect(payload.invalidLifespans).toBe(1);
  });

  it('birthYear null goes to invalidLifespans', () => {
    const payload = computeAvgLifespanBySexCentury([
      { sex: 'F', birthYear: null, deathYear: 1900 },
    ]);
    expect(payload.invalidLifespans).toBe(1);
    expect(payload.excludedUnknown).toBe(0);
  });

  it('deathYear null goes to invalidLifespans', () => {
    const payload = computeAvgLifespanBySexCentury([
      { sex: 'M', birthYear: 1850, deathYear: null },
    ]);
    expect(payload.invalidLifespans).toBe(1);
  });

  it('parser throws when the payload is not an array', () => {
    expect(() => computeAvgLifespanBySexCentury({ not: 'array' })).toThrow(Error);
    expect(() => parseLifespanEntries('abc')).toThrow(/payload must be an array/);
  });

  it('parser throws when element is not an object, with index in the message', () => {
    expect(() => parseLifespanEntries([{ sex: 'F', birthYear: 1, deathYear: 2 }, 42]))
      .toThrow(/element\[1\] must be an object/);
  });

  it('parser throws when sex is outside the enum, with field and index', () => {
    expect(() => parseLifespanEntries([{ sex: 'X', birthYear: 1, deathYear: 2 }]))
      .toThrow(/element\[0\]\.sex/);
  });

  it('parser throws when birthYear is not a number, with field name in the message', () => {
    expect(() => parseLifespanEntries([
      { sex: 'F', birthYear: 1, deathYear: 2 },
      { sex: 'F', birthYear: '1800', deathYear: 2 },
    ])).toThrow(/element\[1\]\.birthYear must be a number or null/);
  });

  it('multiple centuries ascending and deterministic with respect to input order', () => {
    const ordered = [
      ...sameSex(10, 'F', 1750, 1810),
      ...sameSex(10, 'F', 1850, 1910),
      ...sameSex(10, 'M', 1950, 2010),
    ];
    const a = computeAvgLifespanBySexCentury(ordered);
    const reversed = computeAvgLifespanBySexCentury([...ordered].reverse());
    expect(a.centuries.map((c) => c.start)).toEqual([1700, 1800, 1900]);
    expect(a.centuries.map((c) => c.label)).toEqual(['1700-1799', '1800-1899', '1900-1999']);
    expect(JSON.stringify(a)).toBe(JSON.stringify(reversed));
  });

  it('empty input keeps the payload intact without throw', () => {
    const payload = computeAvgLifespanBySexCentury([]);
    expect(payload).toEqual({
      sexes: ['F', 'M'],
      centuries: [],
      matrix: [],
      sampleSizes: [],
      validLifespans: 0,
      invalidLifespans: 0,
      excludedUnknown: 0,
    });
  });
});
