import { describe, it, expect } from 'vitest';
import { computeBirthsByCountry } from './births-by-country';

describe('computeBirthsByCountry', () => {
  it('takes the last token when birthPlace has multiple commas', () => {
    const res = computeBirthsByCountry([
      { birthDate: { date: '1990-01-01' }, birthPlace: 'Bandung, Jawa Barat, Indonesia' },
    ]);
    expect(res.items).toEqual([{ label: 'indonesia', count: 1 }]);
    expect(res.totalDated).toBe(1);
  });

  it('uses the whole string when birthPlace has no comma', () => {
    const res = computeBirthsByCountry([
      { birthDate: { date: '1990' }, birthPlace: 'Indonesia' },
    ]);
    expect(res.items).toEqual([{ label: 'indonesia', count: 1 }]);
  });

  it('normalises the label to lowercase', () => {
    const res = computeBirthsByCountry([
      { birthDate: { date: '1990' }, birthPlace: 'INDONESIA' },
      { birthDate: { date: '1991' }, birthPlace: 'Jakarta, Indonesia' },
    ]);
    expect(res.items).toEqual([{ label: 'indonesia', count: 2 }]);
  });

  it('trims spaces around the place and around the token after the comma', () => {
    const res = computeBirthsByCountry([
      { birthDate: { date: '1990' }, birthPlace: '  Malaysia  ' },
      { birthDate: { date: '1991' }, birthPlace: 'KL,   Malaysia ' },
    ]);
    expect(res.items).toEqual([{ label: 'malaysia', count: 2 }]);
  });

  it('aggregates counts from many entries', () => {
    const res = computeBirthsByCountry([
      { birthDate: { date: '1990' }, birthPlace: 'Indonesia' },
      { birthDate: { date: '1990' }, birthPlace: 'Surabaya, Indonesia' },
      { birthDate: { date: '1991' }, birthPlace: 'Malaysia' },
      { birthDate: { date: '1991' }, birthPlace: 'MALAYSIA' },
      { birthDate: { date: '1992' }, birthPlace: 'Jakarta, Malaysia' },
      { birthDate: { date: '1992' }, birthPlace: 'Singapore' },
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
    const res = computeBirthsByCountry([
      { birthDate: { date: '1990' }, birthPlace: 'A Country' },
      { birthDate: { date: '1990' }, birthPlace: 'Z Country' },
      { birthDate: { date: '1990' }, birthPlace: 'Z Country' },
    ]);
    expect(res.items.map((row) => row.label)).toEqual(['z country', 'a country']);
  });

  it('sorts count ties alphabetically with localeCompare', () => {
    const res = computeBirthsByCountry([
      { birthDate: { date: '1990' }, birthPlace: 'zambia' },
      { birthDate: { date: '1990' }, birthPlace: 'brazil' },
      { birthDate: { date: '1990' }, birthPlace: 'argentina' },
    ]);
    expect(res.items.map((row) => row.label)).toEqual(['argentina', 'brazil', 'zambia']);
  });

  it('counts totalDated and excludedNoPlace exactly', () => {
    const res = computeBirthsByCountry([
      { birthDate: { date: '1990' }, birthPlace: 'Indonesia' },
      { birthPlace: 'Malaysia' },
      { birthDate: { date: '1991' } },
      { birthDate: { date: '1992' }, birthPlace: 'Indonesia' },
      {},
    ]);
    expect(res.totalDated).toBe(2);
    expect(res.excludedNoPlace).toBe(3);
    expect(res.items).toEqual([{ label: 'indonesia', count: 2 }]);
  });

  it('returns a zeroed result for empty input', () => {
    const res = computeBirthsByCountry([]);
    expect(res.items).toEqual([]);
    expect(res.totalDated).toBe(0);
    expect(res.excludedNoPlace).toBe(0);
  });

  it('throws an Error when input is not an array', () => {
    expect(() => computeBirthsByCountry('bukan array')).toThrowError(
      'births-by-country: input must be an array',
    );
    expect(() => computeBirthsByCountry(undefined)).toThrowError(
      'births-by-country: input must be an array',
    );
  });

  it('throws an Error with index when an entry is not an object', () => {
    const act = () =>
      computeBirthsByCountry([
        { birthDate: { date: '1990' }, birthPlace: 'Indonesia' },
        42,
      ]);
    expect(act).toThrowError('births-by-country: entry at index 1 must be an object');
  });

  it('throws an Error when birthDate is present but not an object', () => {
    const act = () =>
      computeBirthsByCountry([{ birthDate: '1990-01-01', birthPlace: 'Indonesia' }]);
    expect(act).toThrowError('births-by-country: entry at index 0 birthDate must be an object');
  });

  it('throws an Error when birthDate.date is present but not a string', () => {
    const act = () =>
      computeBirthsByCountry([
        { birthDate: { date: 1990 }, birthPlace: 'Indonesia' },
      ]);
    expect(act).toThrowError(
      'births-by-country: entry at index 0 birthDate.date must be a string',
    );
  });

  it('throws an Error when birthPlace is present but not a string', () => {
    const act = () =>
      computeBirthsByCountry([{ birthDate: { date: '1990' }, birthPlace: 17 }]);
    expect(act).toThrowError(
      'births-by-country: entry at index 0 birthPlace must be a string',
    );
  });

  it('excludes entries whose birthDate carries no date', () => {
    const res = computeBirthsByCountry([
      { birthDate: {}, birthPlace: 'Indonesia' },
    ]);
    expect(res.items).toEqual([]);
    expect(res.totalDated).toBe(0);
    expect(res.excludedNoPlace).toBe(1);
  });

  it('excludes entries whose date is an empty or blank string', () => {
    const res = computeBirthsByCountry([
      { birthDate: { date: '' }, birthPlace: 'Indonesia' },
      { birthDate: { date: '   ' }, birthPlace: 'Indonesia' },
      { birthDate: { date: '1990' }, birthPlace: 'Indonesia' },
    ]);
    expect(res.items).toEqual([{ label: 'indonesia', count: 1 }]);
    expect(res.totalDated).toBe(1);
    expect(res.excludedNoPlace).toBe(2);
  });

  it('excludes entries whose birthPlace is an empty or blank string', () => {
    const res = computeBirthsByCountry([
      { birthDate: { date: '1990' }, birthPlace: '' },
      { birthDate: { date: '1991' }, birthPlace: '  ' },
      { birthDate: { date: '1992' }, birthPlace: 'Malaysia' },
    ]);
    expect(res.items).toEqual([{ label: 'malaysia', count: 1 }]);
    expect(res.totalDated).toBe(1);
    expect(res.excludedNoPlace).toBe(2);
  });

  it('throws every Error with the births-by-country prefix', () => {
    const cases: Array<() => unknown> = [
      () => computeBirthsByCountry(null),
      () => computeBirthsByCountry([null]),
      () => computeBirthsByCountry([{ birthDate: [] }]),
      () => computeBirthsByCountry([{ birthDate: { date: true } }]),
      () => computeBirthsByCountry([{ birthPlace: {} }]),
    ];
    for (const act of cases) {
      expect(act).toThrowError(/^births-by-country:/);
    }
  });
});
