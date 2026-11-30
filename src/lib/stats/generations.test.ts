/**
 * Dedicated test v282 phase i: computeGenerations (src/lib/stats/generations.ts).
 * Test-only, pure: no DB, no network, no real clock.
 *
 * 12 firm contract cases v282 (18 Oct 2026): empty; one founder; linear
 * chain; two separate roots; a child of two parents takes the max; diamond;
 * discontinuous components; cycles broken deterministically without hanging; chain
 * length 10; shuffled input order identical; two paths take the max; mixed
 * valid and orphan.
 */
import { describe, expect, it } from 'vitest';
import { computeGenerations, type GenerationEdge } from './generations';

function edge(childId: string, parentId: string): GenerationEdge {
  return { childId, parentId };
}

describe('v282 computeGenerations phase i', () => {
  it('case 1: no edges yields an empty object and count 0', () => {
    expect(computeGenerations([])).toEqual({
      depthByMember: {},
      generationCount: 0,
    });
  });

  it('case 2: one founder depth 1, their child depth 2', () => {
    const r = computeGenerations([edge('c1', 'p1')]);
    expect(r.depthByMember).toEqual({ c1: 2, p1: 1 });
    expect(r.generationCount).toBe(2);
  });

  it('case 3: linear chain of 4 members with tiered depth', () => {
    const r = computeGenerations([
      edge('c1', 'p1'),
      edge('c2', 'c1'),
      edge('c3', 'c2'),
    ]);
    expect(r.depthByMember).toEqual({ c1: 2, c2: 3, c3: 4, p1: 1 });
    expect(r.generationCount).toBe(4);
  });

  it('case 4: two separate roots each depth 1, count 2', () => {
    const r = computeGenerations([edge('a1', 'r1'), edge('b1', 'r2')]);
    expect(r.depthByMember).toEqual({ a1: 2, b1: 2, r1: 1, r2: 1 });
    expect(r.generationCount).toBe(2);
  });

  it('case 5: child of two parents takes the maximum depth', () => {
    const r = computeGenerations([
      edge('c', 'p1'),
      edge('c', 'p2'),
      edge('p2', 'gp'),
    ]);
    expect(r.depthByMember).toEqual({ c: 3, gp: 1, p1: 1, p2: 2 });
    expect(r.generationCount).toBe(3);
  });

  it('case 6: diamond where two paths meet stays depth 3', () => {
    const r = computeGenerations([
      edge('p1', 'gp'),
      edge('p2', 'gp'),
      edge('c', 'p1'),
      edge('c', 'p2'),
    ]);
    expect(r.depthByMember).toEqual({ c: 3, gp: 1, p1: 2, p2: 2 });
    expect(r.generationCount).toBe(3);
  });

  it('case 7: discontinuous components counted independently, count is the global max', () => {
    const r = computeGenerations([
      edge('a1', 'r1'),
      edge('a2', 'a1'),
      edge('b1', 'r2'),
    ]);
    expect(r.depthByMember).toEqual({ a1: 2, a2: 3, b1: 2, r1: 1, r2: 1 });
    expect(r.generationCount).toBe(3);
  });

  it('case 8: a two member cycle broken deterministically without hanging', () => {
    const r = computeGenerations([edge('c', 'p'), edge('p', 'c')]);
    // // Break by ascending parentId: edge {child p, parent c} is dropped because
    // // parent c is the smallest, leaving edge {child c, parent p}: p founder depth 1,
    // // c depth 2. The process terminates, no infinite loop.
    expect(r.depthByMember).toEqual({ c: 2, p: 1 });
    expect(r.generationCount).toBe(2);
  });

  it('case 9: a chain of length 10 yields count 10', () => {
    const edges: GenerationEdge[] = [];
    for (let i = 2; i <= 10; i += 1) {
      edges.push(edge(`n${i}`, `n${i - 1}`));
    }
    const r = computeGenerations(edges);
    expect(r.generationCount).toBe(10);
    expect(r.depthByMember.n1).toBe(1);
    expect(r.depthByMember.n10).toBe(10);
  });

  it('case 10: shuffled input order yields an identical result', () => {
    const sorted = [
      edge('c', 'p1'),
      edge('c', 'p2'),
      edge('p1', 'gp'),
      edge('p2', 'gp'),
    ];
    const shuffled = [sorted[3], sorted[0], sorted[2], sorted[1]];
    const rSorted = computeGenerations(sorted);
    const rShuffled = computeGenerations(shuffled);
    expect(rShuffled).toEqual(rSorted);
    expect(rShuffled.generationCount).toBe(3);
  });

  it('case 11: two paths of different length take the longest', () => {
    const r = computeGenerations([
      edge('x', 'r'),
      edge('c', 'x'),
      edge('c', 'r'),
    ]);
    // r depth 1, x depth 2, c ambil maks(2,1) + 1 = 3.
    expect(r.depthByMember).toEqual({ c: 3, r: 1, x: 2 });
    expect(r.generationCount).toBe(3);
  });

  it('case 12: a mix of a valid chain and separate orphan pairs', () => {
    const r = computeGenerations([
      edge('p', 'gp'),
      edge('c', 'p'),
      edge('oC', 'oP'),
    ]);
    expect(r.depthByMember).toEqual({
      c: 3,
      gp: 1,
      oC: 2,
      oP: 1,
      p: 2,
    });
    expect(r.generationCount).toBe(3);
  });
});
