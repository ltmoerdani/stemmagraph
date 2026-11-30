import { describe, expect, it } from 'vitest';
import {
  computeChildrenPerFamilyDistribution,
  type FamilyChildrenInput,
} from './children-per-family';

describe('computeChildrenPerFamilyDistribution', () => {
  it('happy path multiple families yields children buckets ASC', () => {
    const input: FamilyChildrenInput[] = [
      { familyId: 'f1', childIds: ['c1', 'c2', 'c3'] },
      { familyId: 'f2', childIds: ['c1'] },
      { familyId: 'f3', childIds: ['c1', 'c2'] },
    ];

    expect(computeChildrenPerFamilyDistribution(input)).toEqual({
      distribution: [
        { children: 1, familyCount: 1 },
        { children: 2, familyCount: 1 },
        { children: 3, familyCount: 1 },
      ],
      familyCount: 3,
      average: 2,
    });
  });

  it('family without children lands in children bucket 0 at the first position', () => {
    const input: FamilyChildrenInput[] = [
      { familyId: 'f1', childIds: ['c1', 'c2'] },
      { familyId: 'f2', childIds: [] },
      { familyId: 'f3', childIds: ['c1'] },
    ];

    expect(computeChildrenPerFamilyDistribution(input)).toEqual({
      distribution: [
        { children: 0, familyCount: 1 },
        { children: 1, familyCount: 1 },
        { children: 2, familyCount: 1 },
      ],
      familyCount: 3,
      average: 1,
    });
  });

  it('duplicate childIds within one family counted once (Set dedupe)', () => {
    const input: FamilyChildrenInput[] = [
      { familyId: 'f1', childIds: ['x', 'x', 'y', 'x', 'z'] },
    ];

    expect(computeChildrenPerFamilyDistribution(input)).toEqual({
      distribution: [{ children: 3, familyCount: 1 }],
      familyCount: 1,
      average: 3,
    });
  });

  it('dedupe applies per family, not across families', () => {
    const input: FamilyChildrenInput[] = [
      { familyId: 'f1', childIds: ['a', 'a'] },
      { familyId: 'f2', childIds: ['a', 'b'] },
    ];

    expect(computeChildrenPerFamilyDistribution(input)).toEqual({
      distribution: [
        { children: 1, familyCount: 1 },
        { children: 2, familyCount: 1 },
      ],
      familyCount: 2,
      average: 1.5,
    });
  });

  it('average rounded to 1 decimal (2 divided by 3 becomes 0.7)', () => {
    const input: FamilyChildrenInput[] = [
      { familyId: 'f1', childIds: ['c1'] },
      { familyId: 'f2', childIds: ['c1'] },
      { familyId: 'f3', childIds: [] },
    ];

    expect(computeChildrenPerFamilyDistribution(input).average).toBe(0.7);
  });

  it('average 1.5 for 3 children from 2 families', () => {
    const input: FamilyChildrenInput[] = [
      { familyId: 'f1', childIds: ['c1', 'c2'] },
      { familyId: 'f2', childIds: ['c1'] },
    ];

    expect(computeChildrenPerFamilyDistribution(input).average).toBe(1.5);
  });

  it('empty input yields average 0 and an empty distribution', () => {
    expect(computeChildrenPerFamilyDistribution([])).toEqual({
      distribution: [],
      familyCount: 0,
      average: 0,
    });
  });

  it('single family yields one bucket and an average equal to childCount', () => {
    const input: FamilyChildrenInput[] = [
      { familyId: 'only', childIds: ['c1', 'c2', 'c3', 'c4'] },
    ];

    expect(computeChildrenPerFamilyDistribution(input)).toEqual({
      distribution: [{ children: 4, familyCount: 1 }],
      familyCount: 1,
      average: 4,
    });
  });

  it('familyCount counts every family including those with 0 children', () => {
    const input: FamilyChildrenInput[] = [
      { familyId: 'f1', childIds: [] },
      { familyId: 'f2', childIds: [] },
      { familyId: 'f3', childIds: ['c1'] },
    ];

    const result = computeChildrenPerFamilyDistribution(input);

    expect(result.familyCount).toBe(3);
    expect(result.distribution).toEqual([
      { children: 0, familyCount: 2 },
      { children: 1, familyCount: 1 },
    ]);
  });

  it('all families without children yield average 0 and only bucket 0', () => {
    const input: FamilyChildrenInput[] = [
      { familyId: 'f1', childIds: [] },
      { familyId: 'f2', childIds: [] },
    ];

    expect(computeChildrenPerFamilyDistribution(input)).toEqual({
      distribution: [{ children: 0, familyCount: 2 }],
      familyCount: 2,
      average: 0,
    });
  });

  it('bucket without real data does not appear between other buckets', () => {
    const input: FamilyChildrenInput[] = [
      { familyId: 'f1', childIds: ['c1'] },
      { familyId: 'f2', childIds: ['c1', 'c2', 'c3', 'c4'] },
    ];

    const result = computeChildrenPerFamilyDistribution(input);

    expect(result.distribution).toEqual([
      { children: 1, familyCount: 1 },
      { children: 4, familyCount: 1 },
    ]);
  });

  it('shuffled input order yields exactly the same result (deterministic)', () => {
    const base: FamilyChildrenInput[] = [
      { familyId: 'a', childIds: ['1', '2', '3'] },
      { familyId: 'b', childIds: ['1'] },
      { familyId: 'c', childIds: ['1', '2'] },
      { familyId: 'd', childIds: [] },
    ];
    const shuffled = [base[3], base[1], base[0], base[2]];

    expect(computeChildrenPerFamilyDistribution(shuffled)).toEqual(
      computeChildrenPerFamilyDistribution(base),
    );
  });

  it('input and childIds are not mutated', () => {
    const childIds = ['c2', 'c1', 'c2'];
    const input: FamilyChildrenInput[] = [{ familyId: 'f1', childIds }];
    const snapshot: FamilyChildrenInput[] = JSON.parse(JSON.stringify(input));

    computeChildrenPerFamilyDistribution(input);

    expect(input).toEqual(snapshot);
    expect(childIds).toEqual(['c2', 'c1', 'c2']);
  });
});
