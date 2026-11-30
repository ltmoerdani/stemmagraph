// v399: unit tests for the place distribution aggregation module.
// Coverage: 2-decimal cell aggregation, count per cell, exclusion of entries
// without coordinates and coordinates out of range, input validation, deterministic
// ordering, and the pure {lat,lng,count} payload guarantee.
import { describe, expect, it } from 'vitest';
import { computePlaceDistribution } from './placeDistribution';

describe('computePlaceDistribution', () => {
  it('throws an error for non-array input', () => {
    expect(() => computePlaceDistribution(null)).toThrow('input must be an array');
    expect(() => computePlaceDistribution('x')).toThrow('input must be an array');
    expect(() => computePlaceDistribution({})).toThrow('input must be an array');
  });

  it('throws an error for a non-object entry', () => {
    expect(() => computePlaceDistribution([42])).toThrow('entry at index 0 must be an object');
    expect(() => computePlaceDistribution([null])).toThrow('entry at index 0 must be an object');
    expect(() => computePlaceDistribution([[]])).toThrow('entry at index 0 must be an object');
  });

  it('throws an error for a latitude/longitude of the wrong type', () => {
    expect(() => computePlaceDistribution([{ latitude: 'x', longitude: 1 }])).toThrow(
      'entry at index 0 latitude must be a number or null',
    );
    expect(() => computePlaceDistribution([{ latitude: 1, longitude: 'y' }])).toThrow(
      'entry at index 0 longitude must be a number or null',
    );
    expect(() => computePlaceDistribution([{ latitude: 1, longitude: undefined }])).toThrow(
      'entry at index 0 longitude must be a number or null',
    );
  });

  it('aggregates two coordinates in the same 2-decimal cell into one point', () => {
    const result = computePlaceDistribution([
      { latitude: -6.20881, longitude: 106.84559 },
      { latitude: -6.20903, longitude: 106.84521 },
    ]);
    expect(result.points).toHaveLength(1);
    expect(result.points[0]).toEqual({ lat: -6.21, lng: 106.85, count: 2 });
    expect(result.totalPlaced).toBe(2);
    expect(result.excludedNoCoords).toBe(0);
  });

  it('coordinates in different cells produce separate points', () => {
    const result = computePlaceDistribution([
      { latitude: -6.2, longitude: 106.8 },
      { latitude: -6.3, longitude: 106.9 },
    ]);
    expect(result.points).toHaveLength(2);
    expect(result.totalPlaced).toBe(2);
  });

  it('excludes places without coordinates from the aggregation', () => {
    const result = computePlaceDistribution([
      { latitude: null, longitude: null },
      { latitude: -6.2, longitude: 106.8 },
    ]);
    expect(result.points).toHaveLength(1);
    expect(result.totalPlaced).toBe(1);
    expect(result.excludedNoCoords).toBe(1);
  });

  it('excludes coordinates outside the official range', () => {
    const result = computePlaceDistribution([
      { latitude: 91, longitude: 0 },
      { latitude: -91, longitude: 0 },
      { latitude: 0, longitude: 181 },
      { latitude: 0, longitude: -181 },
      { latitude: Number.POSITIVE_INFINITY, longitude: 0 },
      { latitude: Number.NaN, longitude: Number.NaN },
      { latitude: 0, longitude: 0 },
    ]);
    expect(result.points).toEqual([{ lat: 0, lng: 0, count: 1 }]);
    expect(result.totalPlaced).toBe(1);
    expect(result.excludedNoCoords).toBe(6);
  });

  it('accepts valid extreme range boundaries', () => {
    const result = computePlaceDistribution([
      { latitude: 90, longitude: 180 },
      { latitude: -90, longitude: -180 },
    ]);
    expect(result.totalPlaced).toBe(2);
    expect(result.excludedNoCoords).toBe(0);
  });

  it('sorts output deterministically: count descending, then lat, then lng', () => {
    const result = computePlaceDistribution([
      { latitude: 1.11, longitude: 2.22 },
      { latitude: 3.33, longitude: 4.44 },
      { latitude: 1.12, longitude: 2.22 },
      { latitude: 3.33, longitude: 4.45 },
      { latitude: -5.5, longitude: 6.6 },
    ]);
    expect(result.points.map((p) => [p.lat, p.lng, p.count])).toEqual([
      [-5.5, 6.6, 1],
      [1.11, 2.22, 1],
      [1.12, 2.22, 1],
      [3.33, 4.44, 1],
      [3.33, 4.45, 1],
    ]);
  });

  it('the pure point payload contains only lat, lng, count', () => {
    const result = computePlaceDistribution([{ latitude: 10.555, longitude: -20.444 }]);
    const keys = Object.keys(result.points[0]).sort();
    expect(keys).toEqual(['count', 'lat', 'lng']);
    expect(result.points[0]).toEqual({ lat: 10.56, lng: -20.44, count: 1 });
  });

  it('an empty array yields an empty result', () => {
    const result = computePlaceDistribution([]);
    expect(result.points).toEqual([]);
    expect(result.totalPlaced).toBe(0);
    expect(result.excludedNoCoords).toBe(0);
  });

  it('rounds -0 to 0 so cell keys stay stable', () => {
    const result = computePlaceDistribution([
      { latitude: -0.001, longitude: -0.001 },
      { latitude: 0.001, longitude: 0.001 },
    ]);
    expect(result.points).toEqual([{ lat: 0, lng: 0, count: 2 }]);
  });
});
