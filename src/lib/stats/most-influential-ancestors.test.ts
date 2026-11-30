import { describe, expect, it } from 'vitest';
import type { FamilyGraph, ParentEdge } from '../genealogy/family-graph';
import { mostInfluentialAncestors } from './most-influential-ancestors';

const edge = (
  child: string,
  fam: string,
  parents: string[],
): ParentEdge => ({ child, fam, parents });

const graphOf = (
  personIds: string[],
  parentEdges: ParentEdge[],
): FamilyGraph => ({ personIds, unions: [], parentEdges });

describe('mostInfluentialAncestors', () => {
  it('case 1: one ancestor with one child counts 1', () => {
    const graph = graphOf(
      ['p1', 'c1'],
      [edge('c1', 'f1', ['p1'])],
    );

    expect(mostInfluentialAncestors(graph)).toEqual([
      { personId: 'p1', descendantCount: 1 },
    ]);
  });

  it('case 2: a 3 generation chain, the top ancestor counts every transitive descendant', () => {
    const graph = graphOf(
      ['gp', 'p', 'c'],
      [edge('p', 'f1', ['gp']), edge('c', 'f2', ['p'])],
    );

    expect(mostInfluentialAncestors(graph)).toEqual([
      { personId: 'gp', descendantCount: 2 },
      { personId: 'p', descendantCount: 1 },
    ]);
  });

  it('case 3: a couple with children together are both candidates with equal counts', () => {
    const graph = graphOf(
      ['ayah', 'ibu', 'c1'],
      [edge('c1', 'f1', ['ayah', 'ibu'])],
    );

    expect(mostInfluentialAncestors(graph)).toEqual([
      { personId: 'ayah', descendantCount: 1 },
      { personId: 'ibu', descendantCount: 1 },
    ]);
  });

  it('case 4: pedigree collapse, a grandparent via 2 paths counted once per person', () => {
    // Grandparent gp has children a and b. Child a has child x, child b has
    // child y. x and y marry and then have child z, so z is reachable
    // from gp through two paths at once.
    const graph = graphOf(
      ['gp', 'a', 'b', 'x', 'y', 'z'],
      [
        edge('a', 'f1', ['gp']),
        edge('b', 'f2', ['gp']),
        edge('x', 'f3', ['a']),
        edge('y', 'f4', ['b']),
        edge('z', 'f5', ['x', 'y']),
      ],
    );

    expect(mostInfluentialAncestors(graph)).toEqual([
      { personId: 'gp', descendantCount: 5 },
      { personId: 'a', descendantCount: 2 },
      { personId: 'b', descendantCount: 2 },
      { personId: 'x', descendantCount: 1 },
      { personId: 'y', descendantCount: 1 },
    ]);
  });

  it('case 5: equal counts tie-break by personId ASC', () => {
    const graph = graphOf(
      ['z9', 'a1', 'k1', 'm1'],
      [edge('k1', 'f1', ['z9']), edge('m1', 'f2', ['a1'])],
    );

    expect(mostInfluentialAncestors(graph).map((r) => r.personId)).toEqual([
      'a1',
      'z9',
    ]);
  });

  it('case 6: descendantCount DESC order correct', () => {
    const graph = graphOf(
      ['besar', 'kecil', 'b1', 'b2', 'b3', 'k1'],
      [
        edge('b1', 'f1', ['besar']),
        edge('b2', 'f2', ['besar']),
        edge('b3', 'f3', ['besar']),
        edge('k1', 'f4', ['kecil']),
      ],
    );

    expect(mostInfluentialAncestors(graph)).toEqual([
      { personId: 'besar', descendantCount: 3 },
      { personId: 'kecil', descendantCount: 1 },
    ]);
  });

  it('case 7: topN truncates the result', () => {
    const graph = graphOf(
      ['p1', 'p2', 'p3', 'c1', 'c2', 'c3'],
      [
        edge('c1', 'f1', ['p1']),
        edge('c2', 'f2', ['p2']),
        edge('c3', 'f3', ['p3']),
      ],
    );

    expect(mostInfluentialAncestors(graph, 2)).toEqual([
      { personId: 'p1', descendantCount: 1 },
      { personId: 'p2', descendantCount: 1 },
    ]);
  });

  it('case 8: topN 0 and negative return an empty array', () => {
    const graph = graphOf(['p1', 'c1'], [edge('c1', 'f1', ['p1'])]);

    expect(mostInfluentialAncestors(graph, 0)).toEqual([]);
    expect(mostInfluentialAncestors(graph, -3)).toEqual([]);
  });

  it('case 9: a graph without parentEdge returns an empty result', () => {
    const graph = graphOf(['p1', 'p2', 'p3'], []);

    expect(mostInfluentialAncestors(graph)).toEqual([]);
  });

  it('case 10: people without children excluded from the result', () => {
    const graph = graphOf(
      ['p1', 'c1', 'c2', 'lajang'],
      [edge('c1', 'f1', ['p1']), edge('c2', 'f2', ['p1'])],
    );

    expect(mostInfluentialAncestors(graph)).toEqual([
      { personId: 'p1', descendantCount: 2 },
    ]);
  });

  it('case 11: a remarriage child recorded in 2 unions still counted once', () => {
    // Parent p1 married twice; child c1 is recorded in both FAMs,
    // child d1 only in the second union. Dedup keeps the count at 2.
    const graph = graphOf(
      ['p1', 'c1', 'd1'],
      [
        edge('c1', 'fam-a', ['p1']),
        edge('c1', 'fam-b', ['p1']),
        edge('d1', 'fam-b', ['p1']),
      ],
    );

    expect(mostInfluentialAncestors(graph)).toEqual([
      { personId: 'p1', descendantCount: 2 },
    ]);
  });

  it('case 12: two calls yield identical results (determinism)', () => {
    const graph = graphOf(
      ['gp', 'p', 'c'],
      [edge('p', 'f1', ['gp']), edge('c', 'f2', ['p'])],
    );

    const first = mostInfluentialAncestors(graph);
    const second = mostInfluentialAncestors(graph);

    expect(second).toEqual(first);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it('case 13: with no topN argument the default 10 truncates a long chain', () => {
    const ids = Array.from({ length: 13 }, (_, i) => `p${i + 1}`);
    const edges = ids.slice(0, 12).map((parent, i) =>
      edge(ids[i + 1], `f${i + 1}`, [parent]),
    );
    const graph = graphOf(ids, edges);

    const result = mostInfluentialAncestors(graph);

    expect(result).toHaveLength(10);
    expect(result[0]).toEqual({ personId: 'p1', descendantCount: 12 });
    expect(result[9]).toEqual({ personId: 'p10', descendantCount: 3 });
  });
});
