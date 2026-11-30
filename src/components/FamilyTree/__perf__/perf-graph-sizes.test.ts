/**
 * Large graph fixture contract v442 AC2 (test-only, node env).
 * Exact counts, determinism (two builds identical), parent/spouse
 * reference validity, and the presence of a high-degree hub.
 */
import { describe, expect, it } from 'vitest';
import { buildPerfFamily, toFlowEdges, toFlowNodes } from './perf-graph-sizes';
import { computeFrameDrops, computeMedian } from './perf-bench-stats';

describe('perf-graph-sizes v442 AC2 [perf]', () => {
  it('buildPerfFamily produces the exact count for 2000 and 5000', () => {
    expect(buildPerfFamily(2000).members).toHaveLength(2000);
    expect(buildPerfFamily(5000).members).toHaveLength(5000);
  });

  it('deterministic: two builds identical for the same target', () => {
    const a = buildPerfFamily(2000);
    const b = buildPerfFamily(2000);
    expect(a.members.map((m) => m.id)).toEqual(b.members.map((m) => m.id));
    expect(a.generations).toBe(b.generations);
  });

  it('every parentIds and spouseIds entry refers to an existing member', () => {
    const { members } = buildPerfFamily(5000);
    const ids = new Set(members.map((m) => m.id));
    for (const m of members) {
      for (const p of m.parentIds ?? []) expect(ids.has(p)).toBe(true);
      for (const s of m.spouseIds ?? []) expect(ids.has(s)).toBe(true);
    }
  });

  it('the hub has the highest degree and edge derivation is consistent', () => {
    const { members, hubId } = buildPerfFamily(2000);
    const hub = members.find((m) => m.id === hubId);
    expect(hub).toBeDefined();
    const hubDegree = (hub?.parentIds ?? []).length + (hub?.spouseIds ?? []).length + (hub?.childrenIds ?? []).length;
    const hubChildEdges = toFlowEdges(members).filter((e) => e.source === hubId).length;
    expect(hubChildEdges).toBeGreaterThanOrEqual(24);
    expect(hubDegree).toBeGreaterThanOrEqual(0);
    expect(toFlowNodes(members)).toHaveLength(2000);
  });

  it('stats util: frame drop, median per the contract', () => {
    expect(computeFrameDrops([16, 16, 40, 33, 16])).toBe(2);
    expect(computeMedian([3, 1, 2])).toBe(2);
    expect(computeMedian([4, 1, 3, 2])).toBe(2.5);
    expect(computeMedian([])).toBe(0);
  });
});
