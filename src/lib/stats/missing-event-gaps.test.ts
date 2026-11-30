import { describe, expect, it } from 'vitest';
import {
  computeMissingEventGaps,
  type PersonRecord,
} from './missing-event-gaps';

function person(overrides: Partial<PersonRecord> = {}): PersonRecord {
  return {
    id: 'p1',
    birthDate: '1900-01-01',
    birthPlace: 'Bandung',
    deathDate: '1980-05-05',
    ...overrides,
  };
}

describe('computeMissingEventGaps', () => {
  it('case 1: empty records yield 4 rows of value 0 and total 0 without throw', () => {
    const result = computeMissingEventGaps([]);
    expect(result.rows).toHaveLength(4);
    for (const row of result.rows) {
      expect(row.value).toBe(0);
      expect(row.total).toBe(0);
    }
  });

  it('case 2: all complete yields value 0 on every row', () => {
    const result = computeMissingEventGaps([
      person(),
      person({ id: 'p2' }),
    ]);
    expect(result.rows.every((row) => row.value === 0)).toBe(true);
    expect(result.rows.every((row) => row.total === 2)).toBe(true);
  });

  it('case 3: all empty yields a value equal to the total', () => {
    const result = computeMissingEventGaps([
      person({ id: 'p1', birthDate: null, birthPlace: null, deathDate: null }),
      person({ id: 'p2', birthDate: null, birthPlace: null, deathDate: null }),
      person({ id: 'p3', birthDate: null, birthPlace: null, deathDate: null }),
    ]);
    expect(result.rows[0]).toEqual({ event: 'BIRT', kind: 'event', value: 3, total: 3 });
    expect(result.rows[1]).toEqual({ event: 'BIRT', kind: 'place', value: 3, total: 3 });
    expect(result.rows[2]).toEqual({ event: 'DEAT', kind: 'event', value: 3, total: 3 });
    expect(result.rows[3]).toEqual({ event: 'DEAT', kind: 'place', value: 0, total: 3 });
  });

  it('case 4: mixed input counted correctly per event', () => {
    const result = computeMissingEventGaps([
      person(),
      person({ id: 'p2', birthDate: null, deathDate: null }),
      person({ id: 'p3', birthPlace: null }),
    ]);
    expect(result.rows[0]).toMatchObject({ value: 1, total: 3 });
    expect(result.rows[1]).toMatchObject({ value: 1, total: 3 });
    expect(result.rows[2]).toMatchObject({ value: 1, total: 3 });
  });

  it('case 5: a blank birthDate counts as missing', () => {
    const result = computeMissingEventGaps([person({ birthDate: '   ' })]);
    expect(result.rows[0].value).toBe(1);
  });

  it('case 6: a filled birthDate does not count as missing', () => {
    const result = computeMissingEventGaps([person({ birthDate: '1875-03-21' })]);
    expect(result.rows[0].value).toBe(0);
  });

  it('case 7: null vs blank vs filled birthPlace', () => {
    const result = computeMissingEventGaps([
      person({ id: 'p1', birthPlace: null }),
      person({ id: 'p2', birthPlace: '  ' }),
      person({ id: 'p3', birthPlace: 'Surabaya' }),
    ]);
    expect(result.rows[1].value).toBe(2);
    expect(result.rows[1].total).toBe(3);
  });

  it('case 8: DEAT placeMissing is always 0 even when other data is empty', () => {
    const result = computeMissingEventGaps([
      person({ id: 'p1', birthDate: null, birthPlace: null, deathDate: null }),
      person({ id: 'p2', birthDate: ' ' }),
    ]);
    expect(result.rows[3]).toEqual({ event: 'DEAT', kind: 'place', value: 0, total: 2 });
  });

  it('case 9: row order stays BIRT-event, BIRT-place, DEAT-event, DEAT-place', () => {
    const result = computeMissingEventGaps([person()]);
    expect(result.rows.map((row) => `${row.event}-${row.kind}`)).toEqual([
      'BIRT-event',
      'BIRT-place',
      'DEAT-event',
      'DEAT-place',
    ]);
  });

  it('case 10: empty id throws an Error with index', () => {
    expect(() => computeMissingEventGaps([person({ id: '' })])).toThrowError(
      /missing-event-gaps: record index 0/,
    );
  });

  it('case 11: numeric birthDate throws an Error with index', () => {
    expect(() =>
      computeMissingEventGaps([person({ id: 'p9' }), person({ birthDate: 1900 as unknown as string })]),
    ).toThrowError(/missing-event-gaps: record index 1 birthDate/);
  });

  it('case 12: boolean birthPlace throws an Error with index', () => {
    expect(() =>
      computeMissingEventGaps([person({ birthPlace: true as unknown as string })]),
    ).toThrowError(/missing-event-gaps: record index 0 birthPlace/);
  });

  it('case 13: non-array records throws an Error with the missing-event-gaps prefix', () => {
    expect(() =>
      computeMissingEventGaps('bukan-array' as unknown as PersonRecord[]),
    ).toThrowError(/missing-event-gaps: records must be an array/);
  });

  it('case 14: non-object entry throws an Error with index', () => {
    expect(() =>
      computeMissingEventGaps([person(), null as unknown as PersonRecord]),
    ).toThrowError(/missing-event-gaps: record index 1 is not an object/);
  });

  it('case 15: determinism, the same input called twice yields identical deep equal output', () => {
    const input: PersonRecord[] = [
      person({ id: 'p1', birthDate: null }),
      person({ id: 'p2', deathDate: ' ', birthPlace: null }),
      person({ id: 'p3' }),
    ];
    const first = computeMissingEventGaps(input);
    const second = computeMissingEventGaps(input);
    expect(second).toEqual(first);
  });
});
