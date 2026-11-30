/**
 * Dedicated testfile GOAL v295 phase i. Mirrors the tree-health.test.ts
 * (v292) pattern: vitest, direct import of the pure module, no server mock.
 * Cases follow the v295 contract: two-generation happy path, three-generation
 * chain, two parents one child, parent without a year (skipped), all
 * dropped, empty graph, older child (negativeCount), wide min max
 * distribution, 1-decimal rounding, shuffle determinism, and
 * negative birth year (before the Common Era).
 */

import { describe, expect, it } from 'vitest';

import { computeAverageGenerationLength } from './generation-length';
import {
  buildFamilyGraph,
  type IndiInput,
} from './family-graph';

function yearsMap(entries: Record<string, number | null | undefined>) {
  return new Map<string, number | null | undefined>(
    Object.entries(entries),
  );
}

describe('computeAverageGenerationLength', () => {
  it('t1: base case one child two parents, two contributions', () => {
    const indis: IndiInput[] = [
      { id: 'P1', fams: ['F1'] },
      { id: 'P2', fams: ['F1'] },
      { id: 'C', famc: [{ fam: 'F1' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const result = computeAverageGenerationLength(
      graph,
      yearsMap({ P1: 1940, P2: 1942, C: 1965 }),
    );
    expect(result.pairCount).toBe(2);
    expect(result.skippedMissing).toBe(0);
    expect(result.negativeCount).toBe(0);
    expect(result.minYears).toBe(23);
    expect(result.maxYears).toBe(25);
    expect(result.averageYears).toBe(24);
  });

  it('t2: happy path two generations GF1 to F to C', () => {
    const indis: IndiInput[] = [
      { id: 'GF1', fams: ['F1'] },
      { id: 'GM1', fams: ['F1'] },
      { id: 'F', fams: ['F2'], famc: [{ fam: 'F1' }] },
      { id: 'M', fams: ['F2'] },
      { id: 'C', famc: [{ fam: 'F2' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const result = computeAverageGenerationLength(
      graph,
      yearsMap({ GF1: 1920, GM1: 1922, F: 1948, M: 1950, C: 1975 }),
    );
    expect(result.pairCount).toBe(4);
    // Contributions 28, 26, 27, 25: total 106 from 4 pairs.
    expect(result.averageYears).toBe(26.5);
    expect(result.negativeCount).toBe(0);
    expect(result.skippedMissing).toBe(0);
  });

  it('t3: three-generation chained evenly', () => {
    const indis: IndiInput[] = [
      { id: 'A', fams: ['F1'] },
      { id: 'B', fams: ['F2'], famc: [{ fam: 'F1' }] },
      { id: 'C', fams: ['F3'], famc: [{ fam: 'F2' }] },
      { id: 'D', famc: [{ fam: 'F3' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const result = computeAverageGenerationLength(
      graph,
      yearsMap({ A: 1900, B: 1930, C: 1960, D: 1990 }),
    );
    expect(result.pairCount).toBe(3);
    expect(result.minYears).toBe(30);
    expect(result.maxYears).toBe(30);
    expect(result.averageYears).toBe(30);
  });

  it('t4: a child of two parents counts as two separate edges', () => {
    const indis: IndiInput[] = [
      { id: 'P1', fams: ['F1'] },
      { id: 'P2', fams: ['F1'] },
      { id: 'C', famc: [{ fam: 'F1' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const result = computeAverageGenerationLength(
      graph,
      yearsMap({ P1: 1950, P2: 1970, C: 1995 }),
    );
    // Two parents one child: two contributions, 45 and 25.
    expect(result.pairCount).toBe(2);
    expect(result.minYears).toBe(25);
    expect(result.maxYears).toBe(45);
    expect(result.averageYears).toBe(35);
  });

  it('t5: one parent without a year dropped, average from valid edges', () => {
    const indis: IndiInput[] = [
      { id: 'P1', fams: ['F1'] },
      { id: 'P2', fams: ['F1'] },
      { id: 'C', famc: [{ fam: 'F1' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const result = computeAverageGenerationLength(
      graph,
      yearsMap({ P1: null, P2: 1940, C: 1965 }),
    );
    expect(result.pairCount).toBe(1);
    expect(result.skippedMissing).toBe(1);
    expect(result.averageYears).toBe(25);
  });

  it('t6: child without a year, two parents, two drops', () => {
    const indis: IndiInput[] = [
      { id: 'P1', fams: ['F1'] },
      { id: 'P2', fams: ['F1'] },
      { id: 'C', famc: [{ fam: 'F1' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const result = computeAverageGenerationLength(
      graph,
      yearsMap({ P1: 1940, P2: undefined, C: null }),
    );
    expect(result.pairCount).toBe(0);
    expect(result.skippedMissing).toBe(2);
    expect(result.negativeCount).toBe(0);
    expect(result.averageYears).toBeNull();
    expect(result.minYears).toBeNull();
    expect(result.maxYears).toBeNull();
  });

  it('t7: all edges dropped because every year is null', () => {
    const indis: IndiInput[] = [
      { id: 'P1', fams: ['F1'] },
      { id: 'P2', fams: ['F1'] },
      { id: 'C', famc: [{ fam: 'F1' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const result = computeAverageGenerationLength(
      graph,
      yearsMap({ P1: null, P2: null, C: null }),
    );
    expect(result.pairCount).toBe(0);
    expect(result.skippedMissing).toBe(2);
    expect(result.negativeCount).toBe(0);
    expect(result.averageYears).toBeNull();
  });

  it('t8: empty graph without edges yields all null', () => {
    const graph = buildFamilyGraph([{ id: 'A' }]);
    const result = computeAverageGenerationLength(
      graph,
      yearsMap({ A: 1990 }),
    );
    expect(result.pairCount).toBe(0);
    expect(result.skippedMissing).toBe(0);
    expect(result.negativeCount).toBe(0);
    expect(result.averageYears).toBeNull();
    expect(result.minYears).toBeNull();
    expect(result.maxYears).toBeNull();
  });

  it('t9: older child, negative length enters the average', () => {
    const indis: IndiInput[] = [
      { id: 'P', fams: ['F1'] },
      { id: 'C', famc: [{ fam: 'F1' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const result = computeAverageGenerationLength(
      graph,
      yearsMap({ P: 1950, C: 1945 }),
    );
    expect(result.pairCount).toBe(1);
    expect(result.negativeCount).toBe(1);
    expect(result.minYears).toBe(-5);
    expect(result.maxYears).toBe(-5);
    expect(result.averageYears).toBe(-5);
  });

  it('t10: wide distribution, min and max raw values correct', () => {
    const indis: IndiInput[] = [
      { id: 'P1', fams: ['F1'] },
      { id: 'P2', fams: ['F1'] },
      { id: 'C', famc: [{ fam: 'F1' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const result = computeAverageGenerationLength(
      graph,
      yearsMap({ P1: 1900, P2: 1950, C: 1990 }),
    );
    expect(result.pairCount).toBe(2);
    expect(result.minYears).toBe(40);
    expect(result.maxYears).toBe(90);
    expect(result.averageYears).toBe(65);
  });

  it('t11: 1-decimal rounding on an average with repeating decimal', () => {
    const indis: IndiInput[] = [
      { id: 'P1', fams: ['F1'] },
      { id: 'P2', fams: ['F1'] },
      { id: 'C1', famc: [{ fam: 'F1' }] },
      { id: 'P3', fams: ['F2'] },
      { id: 'C2', famc: [{ fam: 'F2' }] },
    ];
    const graph = buildFamilyGraph(indis);
    // Contributions 25, 26, 26: total 77 from 3 pairs, 25.666
    // rounded to 25.7.
    const result = computeAverageGenerationLength(
      graph,
      yearsMap({ P1: 1965, P2: 1964, C1: 1990, P3: 1964, C2: 1990 }),
    );
    expect(result.pairCount).toBe(3);
    expect(result.averageYears).toBe(25.7);
    expect(result.minYears).toBe(25);
    expect(result.maxYears).toBe(26);
  });

  it('t12: determinism, shuffling input order yields an identical result', () => {
    const indisA: IndiInput[] = [
      { id: 'P1', fams: ['F1'] },
      { id: 'P2', fams: ['F1'] },
      { id: 'C', famc: [{ fam: 'F1' }] },
      { id: 'GF', fams: ['F2'] },
      { id: 'M', fams: ['F2'], famc: [{ fam: 'F1' }] },
    ];
    const indisB = [...indisA].reverse();
    const years = yearsMap({ P1: 1930, P2: 1932, C: 1960, GF: 1905, M: 1958 });
    const resultA = computeAverageGenerationLength(
      buildFamilyGraph(indisA),
      years,
    );
    const resultB = computeAverageGenerationLength(
      buildFamilyGraph(indisB),
      years,
    );
    expect(resultA).toEqual(resultB);
    expect(resultA.pairCount).toBe(4);
  });

  it('t13: negative birth year before the Common Era is still counted', () => {
    const indis: IndiInput[] = [
      { id: 'P', fams: ['F1'] },
      { id: 'C', famc: [{ fam: 'F1' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const result = computeAverageGenerationLength(
      graph,
      yearsMap({ P: -50, C: -25 }),
    );
    expect(result.pairCount).toBe(1);
    expect(result.averageYears).toBe(25);
    expect(result.negativeCount).toBe(0);
  });

  it('t14: NaN is dropped into skippedMissing, not the average', () => {
    const indis: IndiInput[] = [
      { id: 'P1', fams: ['F1'] },
      { id: 'P2', fams: ['F1'] },
      { id: 'C', famc: [{ fam: 'F1' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const result = computeAverageGenerationLength(
      graph,
      yearsMap({ P1: Number.NaN, P2: 1940, C: 1965 }),
    );
    expect(result.pairCount).toBe(1);
    expect(result.skippedMissing).toBe(1);
    expect(result.averageYears).toBe(25);
  });
});
