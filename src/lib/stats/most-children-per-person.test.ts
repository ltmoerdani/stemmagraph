import { describe, expect, it } from 'vitest';
import {
  mostChildrenPerPerson,
  type ParentChildInput,
} from './most-children-per-person';

function rangeChildren(prefix: string, count: number, parentIds: string[]): ParentChildInput[] {
  const rows: ParentChildInput[] = [];
  for (let i = 1; i <= count; i += 1) {
    rows.push({ childId: `${prefix}${i}`, parentIds: [...parentIds] });
  }
  return rows;
}

describe('mostChildrenPerPerson', () => {
  it('case 1: aggregation across FAMS, person A wins 5+4+3=12 from 3 families', () => {
    const input: ParentChildInput[] = [
      ...rangeChildren('f1c', 5, ['A']),
      ...rangeChildren('f2c', 4, ['A']),
      ...rangeChildren('f3c', 3, ['A']),
      ...rangeChildren('d', 8, ['B']),
    ];

    expect(mostChildrenPerPerson(input)).toEqual([
      { parentId: 'A', childCount: 12 },
      { parentId: 'B', childCount: 8 },
    ]);
  });

  it('case 2: childCount ties broken by lexicographic parentId ASC', () => {
    const input: ParentChildInput[] = [
      { childId: 'x1', parentIds: ['X'] },
      { childId: 'x2', parentIds: ['X'] },
      { childId: 'w1', parentIds: ['W'] },
      { childId: 'w2', parentIds: ['W'] },
      { childId: 'y1', parentIds: ['Y'] },
    ];

    expect(mostChildrenPerPerson(input)).toEqual([
      { parentId: 'W', childCount: 2 },
      { parentId: 'X', childCount: 2 },
      { parentId: 'Y', childCount: 1 },
    ]);
  });

  it('case 3: pair dedupe (parentId, childId), duplicate rows and duplicate parentIds counted once', () => {
    const input: ParentChildInput[] = [
      { childId: 'c1', parentIds: ['P'] },
      { childId: 'c1', parentIds: ['P'] },
      { childId: 'c2', parentIds: ['P'] },
      { childId: 'c3', parentIds: ['P', 'P'] },
    ];

    expect(mostChildrenPerPerson(input)).toEqual([
      { parentId: 'P', childCount: 3 },
    ]);
  });

  it('case 4: a single parent with one child counts, a child without parents has no effect', () => {
    const input: ParentChildInput[] = [
      { childId: 'c1', parentIds: ['P'] },
      { childId: 'c2', parentIds: [] },
    ];

    expect(mostChildrenPerPerson(input)).toEqual([
      { parentId: 'P', childCount: 1 },
    ]);
  });

  it('case 5: a child of two parents counts for both parents', () => {
    const input: ParentChildInput[] = [
      { childId: 'c1', parentIds: ['M', 'F'] },
    ];

    expect(mostChildrenPerPerson(input)).toEqual([
      { parentId: 'F', childCount: 1 },
      { parentId: 'M', childCount: 1 },
    ]);
  });

  it('case 6: default topN 10 truncates, a topN above the parent count returns all', () => {
    const input: ParentChildInput[] = [];
    for (let i = 1; i <= 12; i += 1) {
      input.push(...rangeChildren(`p${i}c`, 1, [`p${String(i).padStart(2, '0')}`]));
    }

    expect(mostChildrenPerPerson(input)).toHaveLength(10);
    expect(mostChildrenPerPerson(input, 20)).toHaveLength(12);
  });

  it('case 7: topN 0 and negative yield an empty array', () => {
    const input: ParentChildInput[] = [{ childId: 'c1', parentIds: ['P'] }];

    expect(mostChildrenPerPerson(input, 0)).toEqual([]);
    expect(mostChildrenPerPerson(input, -3)).toEqual([]);
  });

  it('case 8: extreme values of 44 and 69 children intact without overflow', () => {
    const input: ParentChildInput[] = [
      ...rangeChildren('n', 44, ['nabatanzi']),
      ...rangeChildren('v', 69, ['vassilyev']),
    ];

    expect(mostChildrenPerPerson(input, 2)).toEqual([
      { parentId: 'vassilyev', childCount: 69 },
      { parentId: 'nabatanzi', childCount: 44 },
    ]);
  });

  it('case 9: empty input yields an empty array', () => {
    expect(mostChildrenPerPerson([])).toEqual([]);
    expect(mostChildrenPerPerson([], 5)).toEqual([]);
  });

  it('case 10: determinism, shuffled input order yields identical output', () => {
    const input: ParentChildInput[] = [
      ...rangeChildren('a', 3, ['P1']),
      ...rangeChildren('b', 5, ['P2']),
      ...rangeChildren('c', 2, ['P3', 'P1']),
    ];
    const baseline = mostChildrenPerPerson(input, 5);

    const shuffled = [...input];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = (i * 7 + 3) % (i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    expect(mostChildrenPerPerson(shuffled, 5)).toEqual(baseline);
  });

  it('case 11: childCount strictly DESC across the whole result', () => {
    const input: ParentChildInput[] = [
      ...rangeChildren('a', 4, ['PA']),
      ...rangeChildren('b', 7, ['PB']),
      ...rangeChildren('c', 4, ['PC']),
      ...rangeChildren('d', 1, ['PD']),
    ];

    const result = mostChildrenPerPerson(input, 10);
    for (let i = 1; i < result.length; i += 1) {
      expect(result[i - 1].childCount).toBeGreaterThanOrEqual(result[i].childCount);
    }
    expect(result[0].childCount).toBe(7);
  });

  it('case 12: a person appearing only as a child produces no childCount 0 entry', () => {
    const input: ParentChildInput[] = [
      { childId: 'K1', parentIds: ['P1'] },
      { childId: 'c2', parentIds: ['P1', 'P2'] },
    ];

    const result = mostChildrenPerPerson(input, 10);
    expect(result).toEqual([
      { parentId: 'P1', childCount: 2 },
      { parentId: 'P2', childCount: 1 },
    ]);
    expect(result.some((entry) => entry.parentId === 'K1')).toBe(false);
  });
});
