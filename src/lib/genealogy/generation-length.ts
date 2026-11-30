/**
 * Pure average-generation-length module for GOAL v295 phase i.
 *
 * No imports except types from family-graph (which is also
 * pure). Metric: computeAverageGenerationLength computes the average
 * generation length from parent-child pairs on the graph. For each
 * ParentEdge and each parent in edge.parents, when both the child's
 * birth year and the parent's birth year are numbers, length = birthYear(child)
 * minus birthYear(parent). One child with two parents yields two separate
 * contributions (precedent: parentEdges in buildFamilyGraph).
 *
 * A pair whose child or parent birth year is missing (undefined,
 * null, NaN) is dropped from the average and counted in
 * skippedMissing. A negative length (child recorded older than the
 * parent, an anomalous datum) still enters the average, data-driven with no
 * hiding, and is counted in negativeCount so the consumer can judge data
 * quality.
 *
 * The generation length definition is an internal definition [inference],
 * NOT claimed as a standard webtrees formula; the metric anchor
 * "average generation length" of the Tree health tab is verified in the
 * MagicSunday/webtrees-statistics README (wake-41 and wake-42).
 * Rounding to 1 decimal follows the v287 family-size average pattern.
 */

import type { FamilyGraph } from './family-graph';

export interface GenerationLengthResult {
  pairCount: number;
  skippedMissing: number;
  negativeCount: number;
  minYears: number | null;
  maxYears: number | null;
  averageYears: number | null;
}

type BirthYears = Map<string, number | null | undefined>;

function isKnownYear(value: number | null | undefined): value is number {
  return typeof value === 'number' && !Number.isNaN(value);
}

/**
 * Average generation length over the whole graph. A graph without edges or
 * with every pair dropped yields null averageYears, minYears, and
 * maxYears; skippedMissing is still populated. The result is deterministic
 * against edge order because the sum does not depend on order.
 * min and max use raw values before rounding; only
 * averageYears is rounded to 1 decimal.
 */
export function computeAverageGenerationLength(
  graph: FamilyGraph,
  birthYears: BirthYears,
): GenerationLengthResult {
  const lengths: number[] = [];
  let skippedMissing = 0;
  let negativeCount = 0;

  for (const edge of graph.parentEdges) {
    const childYear = birthYears.get(edge.child);
    if (!isKnownYear(childYear)) {
      skippedMissing += edge.parents.length;
      continue;
    }
    for (const parent of edge.parents) {
      const parentYear = birthYears.get(parent);
      if (!isKnownYear(parentYear)) {
        skippedMissing += 1;
        continue;
      }
      const length = childYear - parentYear;
      if (length < 0) {
        negativeCount += 1;
      }
      lengths.push(length);
    }
  }

  const pairCount = lengths.length;
  if (pairCount === 0) {
    return {
      pairCount,
      skippedMissing,
      negativeCount,
      minYears: null,
      maxYears: null,
      averageYears: null,
    };
  }

  const total = lengths.reduce((sum, value) => sum + value, 0);
  const minYears = Math.min(...lengths);
  const maxYears = Math.max(...lengths);
  const averageYears = Math.round((total / pairCount) * 10) / 10;

  return {
    pairCount,
    skippedMissing,
    negativeCount,
    minYears,
    maxYears,
    averageYears,
  };
}
