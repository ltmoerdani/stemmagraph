import { describe, it, expect } from 'vitest';
import { computeResidencesByCountry } from './residences-by-country';

describe('computeResidencesByCountry', () => {
  it('computes the basic multi-country distribution', () => {
    const res = computeResidencesByCountry([
      { personId: 'p1', residences: ['Indonesia'] },
      { personId: 'p2', residences: ['Malaysia'] },
      { personId: 'p3', residences: ['Indonesia'] },
    ]);
    expect(res.countries).toEqual([
      { country: 'Indonesia', count: 2 },
      { country: 'Malaysia', count: 1 },
    ]);
    expect(res.totalEntries).toBe(3);
    expect(res.uniquePersons).toBe(3);
    expect(res.totalResidences).toBe(3);
  });

  it('counts one person with three countries in all three', () => {
    const res = computeResidencesByCountry([
      { personId: 'p1', residences: ['Jerman', 'Amerika Serikat', 'Prancis'] },
    ]);
    expect(res.countries).toEqual([
      { country: 'Amerika Serikat', count: 1 },
      { country: 'Jerman', count: 1 },
      { country: 'Prancis', count: 1 },
    ]);
    expect(res.uniquePersons).toBe(1);
    expect(res.totalResidences).toBe(3);
  });

  it('dedupes the same person and country pair, two entries counted 1', () => {
    const res = computeResidencesByCountry([
      { personId: 'p1', residences: ['Indonesia'] },
      { personId: 'p1', residences: ['Indonesia'] },
    ]);
    expect(res.countries).toEqual([{ country: 'Indonesia', count: 1 }]);
    expect(res.totalEntries).toBe(2);
    expect(res.uniquePersons).toBe(1);
    expect(res.totalResidences).toBe(1);
  });

  it('dedupes a repeated country within one person residences', () => {
    const res = computeResidencesByCountry([
      { personId: 'p1', residences: ['Indonesia', 'Indonesia', 'Malaysia', 'Indonesia'] },
    ]);
    expect(res.countries).toEqual([
      { country: 'Indonesia', count: 1 },
      { country: 'Malaysia', count: 1 },
    ]);
    expect(res.totalResidences).toBe(2);
  });

  it('yields an identical result when input order is shuffled', () => {
    const urut = computeResidencesByCountry([
      { personId: 'p1', residences: ['Indonesia', 'Malaysia'] },
      { personId: 'p2', residences: ['Indonesia'] },
      { personId: 'p3', residences: ['Jepang'] },
    ]);
    const acak = computeResidencesByCountry([
      { personId: 'p3', residences: ['Jepang'] },
      { personId: 'p2', residences: ['Indonesia'] },
      { personId: 'p1', residences: ['Malaysia', 'Indonesia'] },
    ]);
    expect(acak).toEqual(urut);
  });

  it('counts totalEntries and uniquePersons exactly', () => {
    const res = computeResidencesByCountry([
      { personId: 'p1', residences: ['Indonesia'] },
      { personId: 'p1', residences: ['Malaysia'] },
      { personId: 'p2', residences: ['Indonesia'] },
      { personId: 'p3', residences: [] },
    ]);
    expect(res.totalEntries).toBe(4);
    expect(res.uniquePersons).toBe(3);
  });

  it('equates totalResidences with the sum of country counts', () => {
    const res = computeResidencesByCountry([
      { personId: 'p1', residences: ['A', 'B', 'C'] },
      { personId: 'p2', residences: ['A', 'A'] },
      { personId: 'p3', residences: ['B'] },
    ]);
    const sum = res.countries.reduce((acc, row) => acc + row.count, 0);
    expect(res.totalResidences).toBe(sum);
    expect(res.totalResidences).toBe(5);
  });

  it('sorts countries alphabetically ascending', () => {
    const res = computeResidencesByCountry([
      { personId: 'p1', residences: ['zambia', 'brazil', 'argentina', 'brazil'] },
    ]);
    expect(res.countries.map((row) => row.country)).toEqual([
      'argentina',
      'brazil',
      'zambia',
    ]);
  });

  it('returns no countries for empty input', () => {
    const res = computeResidencesByCountry([]);
    expect(res.countries).toEqual([]);
    expect(res.totalEntries).toBe(0);
    expect(res.uniquePersons).toBe(0);
    expect(res.totalResidences).toBe(0);
  });

  it('treats an empty string as a valid country', () => {
    const res = computeResidencesByCountry([
      { personId: 'p1', residences: [''] },
      { personId: 'p2', residences: [''] },
      { personId: 'p1', residences: [''] },
    ]);
    expect(res.countries).toEqual([{ country: '', count: 2 }]);
    expect(res.totalResidences).toBe(2);
  });

  it('treats an empty residences array as an entry without a country', () => {
    const res = computeResidencesByCountry([
      { personId: 'p1', residences: [] },
    ]);
    expect(res.countries).toEqual([]);
    expect(res.totalEntries).toBe(1);
    expect(res.uniquePersons).toBe(1);
    expect(res.totalResidences).toBe(0);
  });

  it('separates pairs when personId contains special characters', () => {
    const res = computeResidencesByCountry([
      { personId: 'a:b', residences: ['X'] },
      { personId: 'a', residences: ['b:X'] },
    ]);
    expect(res.countries).toHaveLength(2);
    expect(res.countries).toEqual(
      expect.arrayContaining([
        { country: 'X', count: 1 },
        { country: 'b:X', count: 1 },
      ]),
    );
    expect(res.uniquePersons).toBe(2);
    expect(res.totalResidences).toBe(2);
  });

  it('throws an Error when input is not an array', () => {
    expect(() => computeResidencesByCountry('bukan array')).toThrowError(
      'residences-by-country: input must be an array',
    );
    expect(() => computeResidencesByCountry(undefined)).toThrowError(
      'residences-by-country: input must be an array',
    );
  });

  it('throws an Error with index when an entry is not an object, including null and arrays', () => {
    expect(() =>
      computeResidencesByCountry([
        { personId: 'p1', residences: ['Indonesia'] },
        null,
      ]),
    ).toThrowError('residences-by-country: entry at index 1 must be an object');
    expect(() => computeResidencesByCountry([[1, 2]])).toThrowError(
      'residences-by-country: entry at index 0 must be an object',
    );
  });

  it('throws an Error with index when personId is missing or not a string', () => {
    expect(() => computeResidencesByCountry([{ residences: ['X'] }])).toThrowError(
      'residences-by-country: entry at index 0 personId must be a string',
    );
    expect(() =>
      computeResidencesByCountry([{ personId: 7, residences: ['X'] }]),
    ).toThrowError('residences-by-country: entry at index 0 personId must be a string');
  });

  it('throws an Error with index when residences is missing or not an array', () => {
    expect(() => computeResidencesByCountry([{ personId: 'p1' }])).toThrowError(
      'residences-by-country: entry at index 0 residences must be an array',
    );
    expect(() =>
      computeResidencesByCountry([{ personId: 'p1', residences: 'X' }]),
    ).toThrowError('residences-by-country: entry at index 0 residences must be an array');
  });

  it('throws an Error with a double index when a residences element is not a string', () => {
    expect(() =>
      computeResidencesByCountry([
        { personId: 'p1', residences: ['Indonesia'] },
        { personId: 'p2', residences: ['Malaysia', 42] },
      ]),
    ).toThrowError(
      'residences-by-country: entry at index 1 residences[1] must be a string',
    );
  });

  it('throws every Error with the residences-by-country prefix via regex', () => {
    const cases: Array<() => unknown> = [
      () => computeResidencesByCountry(42),
      () => computeResidencesByCountry([null]),
      () => computeResidencesByCountry([{}]),
      () => computeResidencesByCountry([{ personId: 'p1' }]),
      () => computeResidencesByCountry([{ personId: 'p1', residences: [true] }]),
    ];
    for (const act of cases) {
      expect(act).toThrowError(/^residences-by-country:/);
    }
  });
});
