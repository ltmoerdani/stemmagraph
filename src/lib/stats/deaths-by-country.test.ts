import { describe, it, expect } from 'vitest';
import { computeDeathsByCountry } from './deaths-by-country';

describe('computeDeathsByCountry', () => {
  it('takes the last token when deathPlace has multiple commas', () => {
    const res = computeDeathsByCountry([
      { deathDate: { date: '2020-01-01' }, deathPlace: 'Bandung, Jawa Barat, Indonesia' },
    ]);
    expect(res.items).toEqual([{ label: 'indonesia', count: 1 }]);
    expect(res.totalDated).toBe(1);
  });

  it('uses the whole string when deathPlace has no comma', () => {
    const res = computeDeathsByCountry([
      { deathDate: { date: '2020' }, deathPlace: 'Indonesia' },
    ]);
    expect(res.items).toEqual([{ label: 'indonesia', count: 1 }]);
  });

  it('normalises the label to lowercase', () => {
    const res = computeDeathsByCountry([
      { deathDate: { date: '2020' }, deathPlace: 'INDONESIA' },
      { deathDate: { date: '2021' }, deathPlace: 'Jakarta, Indonesia' },
    ]);
    expect(res.items).toEqual([{ label: 'indonesia', count: 2 }]);
  });

  it('trims spaces around the place and around the token after the comma', () => {
    const res = computeDeathsByCountry([
      { deathDate: { date: '2020' }, deathPlace: '  Malaysia  ' },
      { deathDate: { date: '2021' }, deathPlace: 'KL,   Malaysia ' },
    ]);
    expect(res.items).toEqual([{ label: 'malaysia', count: 2 }]);
  });

  it('aggregates counts from many entries', () => {
    const res = computeDeathsByCountry([
      { deathDate: { date: '2020' }, deathPlace: 'Indonesia' },
      { deathDate: { date: '2020' }, deathPlace: 'Surabaya, Indonesia' },
      { deathDate: { date: '2021' }, deathPlace: 'Malaysia' },
      { deathDate: { date: '2021' }, deathPlace: 'MALAYSIA' },
      { deathDate: { date: '2022' }, deathPlace: 'Jakarta, Malaysia' },
      { deathDate: { date: '2022' }, deathPlace: 'Singapore' },
    ]);
    expect(res.items).toEqual([
      { label: 'malaysia', count: 3 },
      { label: 'indonesia', count: 2 },
      { label: 'singapore', count: 1 },
    ]);
    expect(res.totalDated).toBe(6);
    expect(res.excludedNoPlace).toBe(0);
  });

  it('sorts items by count descending', () => {
    const res = computeDeathsByCountry([
      { deathDate: { date: '2020' }, deathPlace: 'A Country' },
      { deathDate: { date: '2020' }, deathPlace: 'Z Country' },
      { deathDate: { date: '2020' }, deathPlace: 'Z Country' },
    ]);
    expect(res.items.map((row) => row.label)).toEqual(['z country', 'a country']);
  });

  it('sorts count ties alphabetically with localeCompare', () => {
    const res = computeDeathsByCountry([
      { deathDate: { date: '2020' }, deathPlace: 'zambia' },
      { deathDate: { date: '2020' }, deathPlace: 'brazil' },
      { deathDate: { date: '2020' }, deathPlace: 'argentina' },
    ]);
    expect(res.items.map((row) => row.label)).toEqual(['argentina', 'brazil', 'zambia']);
  });

  it('counts totalDated and excludedNoPlace exactly', () => {
    const res = computeDeathsByCountry([
      { deathDate: { date: '2020' }, deathPlace: 'Indonesia' },
      { deathPlace: 'Malaysia' },
      { deathDate: { date: '2021' } },
      { deathDate: { date: '2022' }, deathPlace: 'Indonesia' },
      {},
    ]);
    expect(res.totalDated).toBe(2);
    expect(res.excludedNoPlace).toBe(3);
    expect(res.items).toEqual([{ label: 'indonesia', count: 2 }]);
  });

  it('returns a zeroed result for empty input', () => {
    const res = computeDeathsByCountry([]);
    expect(res.items).toEqual([]);
    expect(res.totalDated).toBe(0);
    expect(res.excludedNoPlace).toBe(0);
  });

  it('throws an Error when input is not an array', () => {
    expect(() => computeDeathsByCountry('bukan array')).toThrowError(
      'deaths-by-country: input must be an array',
    );
    expect(() => computeDeathsByCountry(undefined)).toThrowError(
      'deaths-by-country: input must be an array',
    );
  });

  it('throws an Error with index when an entry is not an object', () => {
    const act = () =>
      computeDeathsByCountry([
        { deathDate: { date: '2020' }, deathPlace: 'Indonesia' },
        42,
      ]);
    expect(act).toThrowError('deaths-by-country: entry at index 1 must be an object');
  });

  it('throws an Error when deathDate is present but not an object', () => {
    const act = () =>
      computeDeathsByCountry([{ deathDate: '2020-01-01', deathPlace: 'Indonesia' }]);
    expect(act).toThrowError('deaths-by-country: entry at index 0 deathDate must be an object');
  });

  it('throws an Error when deathDate.date is present but not a string', () => {
    const act = () =>
      computeDeathsByCountry([
        { deathDate: { date: 2020 }, deathPlace: 'Indonesia' },
      ]);
    expect(act).toThrowError(
      'deaths-by-country: entry at index 0 deathDate.date must be a string',
    );
  });

  it('throws an Error when deathPlace is present but not a string', () => {
    const act = () =>
      computeDeathsByCountry([{ deathDate: { date: '2020' }, deathPlace: 17 }]);
    expect(act).toThrowError(
      'deaths-by-country: entry at index 0 deathPlace must be a string',
    );
  });

  it('excludes entries whose deathDate carries no date', () => {
    const res = computeDeathsByCountry([
      { deathDate: {}, deathPlace: 'Indonesia' },
    ]);
    expect(res.items).toEqual([]);
    expect(res.totalDated).toBe(0);
    expect(res.excludedNoPlace).toBe(1);
  });

  it('excludes entries whose date is an empty or blank string', () => {
    const res = computeDeathsByCountry([
      { deathDate: { date: '' }, deathPlace: 'Indonesia' },
      { deathDate: { date: '   ' }, deathPlace: 'Indonesia' },
      { deathDate: { date: '2020' }, deathPlace: 'Indonesia' },
    ]);
    expect(res.items).toEqual([{ label: 'indonesia', count: 1 }]);
    expect(res.totalDated).toBe(1);
    expect(res.excludedNoPlace).toBe(2);
  });

  it('excludes entries whose deathPlace is an empty or blank string', () => {
    const res = computeDeathsByCountry([
      { deathDate: { date: '2020' }, deathPlace: '' },
      { deathDate: { date: '2021' }, deathPlace: '  ' },
      { deathDate: { date: '2022' }, deathPlace: 'Malaysia' },
    ]);
    expect(res.items).toEqual([{ label: 'malaysia', count: 1 }]);
    expect(res.totalDated).toBe(1);
    expect(res.excludedNoPlace).toBe(2);
  });

  it('throws every Error with the deaths-by-country prefix', () => {
    const cases: Array<() => unknown> = [
      () => computeDeathsByCountry(null),
      () => computeDeathsByCountry([null]),
      () => computeDeathsByCountry([{ deathDate: [] }]),
      () => computeDeathsByCountry([{ deathDate: { date: true } }]),
      () => computeDeathsByCountry([{ deathPlace: {} }]),
    ];
    for (const act of cases) {
      expect(act).toThrowError(/^deaths-by-country:/);
    }
  });
});
