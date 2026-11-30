import { describe, expect, it } from 'vitest';
import {
  rankFamiliesByChildren,
  type TopFamiliesInput,
} from './top-largest-families';

describe('rankFamiliesByChildren', () => {
  it('sorts childCount descending in the basic ranking', () => {
    const input: TopFamiliesInput[] = [
      { familyId: 'f1', childIds: ['c1'] },
      { familyId: 'f2', childIds: ['c1', 'c2', 'c3'] },
      { familyId: 'f3', childIds: ['c1', 'c2'] },
    ];

    expect(rankFamiliesByChildren(input)).toEqual([
      { familyId: 'f2', childCount: 3 },
      { familyId: 'f3', childCount: 2 },
      { familyId: 'f1', childCount: 1 },
    ]);
  });

  it('familyId tie-break ascending when childCount is equal', () => {
    const input: TopFamiliesInput[] = [
      { familyId: 'zeta', childIds: ['a', 'b'] },
      { familyId: 'alpha', childIds: ['c', 'd'] },
      { familyId: 'mid', childIds: ['e', 'f'] },
    ];

    expect(rankFamiliesByChildren(input).map((r) => r.familyId)).toEqual([
      'alpha',
      'mid',
      'zeta',
    ]);
  });

  it('an empty result array when all childIds are empty', () => {
    const input: TopFamiliesInput[] = [
      { familyId: 'f1', childIds: [] },
      { familyId: 'f2', childIds: [] },
    ];

    expect(rankFamiliesByChildren(input)).toEqual([]);
  });

  it('topN cuts the result after sorting', () => {
    const input: TopFamiliesInput[] = [
      { familyId: 'a', childIds: ['1'] },
      { familyId: 'b', childIds: ['1', '2', '3', '4'] },
      { familyId: 'c', childIds: ['1', '2', '3'] },
      { familyId: 'd', childIds: ['1', '2'] },
    ];

    expect(rankFamiliesByChildren(input, 2)).toEqual([
      { familyId: 'b', childCount: 4 },
      { familyId: 'c', childCount: 3 },
    ]);
  });

  it('topN 0 yields an empty array', () => {
    const input: TopFamiliesInput[] = [
      { familyId: 'a', childIds: ['1'] },
    ];

    expect(rankFamiliesByChildren(input, 0)).toEqual([]);
  });

  it('negative topN yields an empty array', () => {
    const input: TopFamiliesInput[] = [
      { familyId: 'a', childIds: ['1'] },
    ];

    expect(rankFamiliesByChildren(input, -3)).toEqual([]);
  });

  it('a single family is non-empty and ranked', () => {
    const input: TopFamiliesInput[] = [
      { familyId: 'only', childIds: ['c1', 'c2', 'c3', 'c4'] },
    ];

    expect(rankFamiliesByChildren(input, 10)).toEqual([
      { familyId: 'only', childCount: 4 },
    ]);
  });

  it('the default topN 10 is used when the second argument is omitted', () => {
    const input: TopFamiliesInput[] = [];
    for (let i = 0; i < 15; i += 1) {
      input.push({
        familyId: `f${i.toString().padStart(2, '0')}`,
        childIds: [`c${i}`],
      });
    }

    const result = rankFamiliesByChildren(input);
    expect(result).toHaveLength(10);
    expect(result[0]).toEqual({ familyId: 'f00', childCount: 1 });
  });

  it('duplicate familyId allowed and the result stays deterministic', () => {
    const input: TopFamiliesInput[] = [
      { familyId: 'dup', childIds: ['a', 'b'] },
      { familyId: 'dup', childIds: ['a', 'b'] },
      { familyId: 'other', childIds: ['a'] },
    ];

    const first = rankFamiliesByChildren(input);
    const second = rankFamiliesByChildren(input);

    expect(first).toEqual([
      { familyId: 'dup', childCount: 2 },
      { familyId: 'dup', childCount: 2 },
      { familyId: 'other', childCount: 1 },
    ]);
    expect(first).toEqual(second);
  });

  it('shuffled input order yields exactly the same result', () => {
    const base: TopFamiliesInput[] = [
      { familyId: 'a', childIds: ['1', '2', '3'] },
      { familyId: 'b', childIds: ['1'] },
      { familyId: 'c', childIds: ['1', '2'] },
      { familyId: 'd', childIds: ['1'] },
    ];
    const shuffled = [
      base[3],
      base[1],
      base[0],
      base[2],
    ];

    expect(rankFamiliesByChildren(shuffled)).toEqual(
      rankFamiliesByChildren(base),
    );
  });

  it('the input array is not mutated', () => {
    const input: TopFamiliesInput[] = [
      { familyId: 'b', childIds: ['1', '2'] },
      { familyId: 'a', childIds: ['1', '2', '3'] },
    ];
    const snapshot: TopFamiliesInput[] = JSON.parse(JSON.stringify(input));

    rankFamiliesByChildren(input);

    expect(input).toEqual(snapshot);
    expect(input.map((f) => f.familyId)).toEqual(['b', 'a']);
  });

  it('childIds contents are not mutated', () => {
    const childIds = ['c2', 'c1', 'c3'];
    const input: TopFamiliesInput[] = [{ familyId: 'f1', childIds }];
    const childSnapshot = [...childIds];

    rankFamiliesByChildren(input);

    expect(childIds).toEqual(childSnapshot);
  });

  it('childCount computed from the childIds length including duplicate elements', () => {
    const input: TopFamiliesInput[] = [
      { familyId: 'f1', childIds: ['x', 'x', 'y'] },
    ];

    expect(rankFamiliesByChildren(input)).toEqual([
      { familyId: 'f1', childCount: 3 },
    ]);
  });
});
