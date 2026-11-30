/**
 * Test v326 phase i: consanguinity of couples per union.
 * Mirrors contract 7aecaf9, at least 14 cases, v324 v325 pattern.
 */
import { describe, expect, it } from 'vitest'
import { analyzeConsanguinity } from './consanguinity'
import type { FamilyGraph, ParentEdge, UnionNode } from '../genealogy/family-graph'

function union(fam: string, spouses: string[]): UnionNode {
  return { fam, spouses }
}

function edge(child: string, fam: string, parents: string[]): ParentEdge {
  return { child, fam, parents }
}

function graph(
  unions: UnionNode[] = [],
  parentEdges: ParentEdge[] = [],
  personIds: string[] = [],
): FamilyGraph {
  return { personIds, unions, parentEdges }
}

describe('analyzeConsanguinity', () => {
  it('case 1: empty graph yields zero without throw', () => {
    const r = analyzeConsanguinity(graph())
    expect(r.unionsEvaluated).toBe(0)
    expect(r.unionsSkipped).toBe(0)
    expect(r.unionsWithCommonAncestor).toBe(0)
    expect(r.proportionPct).toBe(0)
    expect(r.degreeCounts).toEqual([])
  })

  it('case 2: a union with one spouse is dropped into skipped', () => {
    const r = analyzeConsanguinity(graph([union('F1', ['A'])]))
    expect(r.unionsEvaluated).toBe(0)
    expect(r.unionsSkipped).toBe(1)
  })

  it('case 3: a union with three spouses is dropped into skipped', () => {
    const r = analyzeConsanguinity(graph([union('F1', ['A', 'B', 'C'])]))
    expect(r.unionsEvaluated).toBe(0)
    expect(r.unionsSkipped).toBe(1)
  })

  it('case 4: couple without shared ancestors, zero', () => {
    const g = graph(
      [union('F1', ['A', 'B'])],
      [edge('X', 'F9', ['A', 'B'])],
    )
    const r = analyzeConsanguinity(g)
    expect(r.unionsEvaluated).toBe(1)
    expect(r.unionsWithCommonAncestor).toBe(0)
    expect(r.proportionPct).toBe(0)
    expect(r.degreeCounts).toEqual([])
  })

  it('case 5: full siblings k=2', () => {
    const g = graph(
      [union('F1', ['A', 'B'])],
      [edge('A', 'F0', ['F', 'M']), edge('B', 'F0', ['F', 'M'])],
    )
    const r = analyzeConsanguinity(g)
    expect(r.unionsWithCommonAncestor).toBe(1)
    expect(r.degreeCounts).toEqual([{ k: 2, count: 1 }])
  })

  it('case 6: first cousins k=4', () => {
    const g = graph(
      [union('F1', ['A', 'B'])],
      [
        edge('A', 'F1a', ['P1']),
        edge('B', 'F1b', ['P2']),
        edge('P1', 'F1c', ['GF', 'GM']),
        edge('P2', 'F1d', ['GF', 'GM']),
      ],
    )
    const r = analyzeConsanguinity(g)
    expect(r.unionsWithCommonAncestor).toBe(1)
    expect(r.degreeCounts).toEqual([{ k: 4, count: 1 }])
  })

  it('case 7: parent and child k=1', () => {
    const g = graph(
      [union('F1', ['P', 'C'])],
      [edge('C', 'F0', ['P'])],
    )
    const r = analyzeConsanguinity(g)
    expect(r.degreeCounts).toEqual([{ k: 1, count: 1 }])
  })

  it('case 8: uncle and nephew k=3 (U and S are siblings, N is a child of S)', () => {
    const g = graph(
      [union('F1', ['U', 'N'])],
      [
        edge('N', 'F0', ['S']),
        edge('S', 'F0b', ['G1', 'G2']),
        edge('U', 'F0c', ['G1', 'G2']),
      ],
    )
    const r = analyzeConsanguinity(g)
    expect(r.degreeCounts).toEqual([{ k: 3, count: 1 }])
  })

  it('case 9: two common ancestor paths take the minimum k', () => {
    const g = graph(
      [union('F1', ['A', 'B'])],
      [
        edge('A', 'F9a', ['GF', 'GM']),
        edge('B', 'F9b', ['GF', 'GM']),
        edge('A', 'F9c', ['X']),
        edge('B', 'F9d', ['X']),
      ],
    )
    const r = analyzeConsanguinity(g)
    // Jalur GF/GM memberi k=4, jalur X memberi k=2, minimum = 2.
    expect(r.degreeCounts).toEqual([{ k: 2, count: 1 }])
  })

  it('case 10: remarriage of two unions with the same couple counted separately', () => {
    const g = graph(
      [union('F1', ['A', 'B']), union('F2', ['B', 'A'])],
      [edge('A', 'F0', ['F', 'M']), edge('B', 'F0', ['F', 'M'])],
    )
    const r = analyzeConsanguinity(g)
    expect(r.unionsEvaluated).toBe(2)
    expect(r.unionsWithCommonAncestor).toBe(2)
    expect(r.degreeCounts).toEqual([{ k: 2, count: 2 }])
    expect(r.proportionPct).toBe(100)
  })

  it('case 11: proportionPct rounded to 1 decimal (1 of 3 = 33.3)', () => {
    const g = graph([
      union('F1', ['A', 'B']),
      union('F2', ['C', 'D']),
      union('F3', ['E', 'G']),
    ])
    // Only A,B are full siblings; C,D and E,G have no ancestors.
    g.parentEdges.push(edge('A', 'F0', ['F', 'M']), edge('B', 'F0', ['F', 'M']))
    const r = analyzeConsanguinity(g)
    expect(r.unionsEvaluated).toBe(3)
    expect(r.unionsWithCommonAncestor).toBe(1)
    expect(r.proportionPct).toBe(33.3)
  })

  it('case 12: degreeCounts sorted by k ascending (k=2 siblings, k=4 cousins)', () => {
    const g = graph([
      union('F1', ['A', 'B']),
      union('F2', ['C', 'D']),
    ])
    g.parentEdges.push(
      edge('A', 'Fa', ['F1x', 'F1y']),
      edge('B', 'Fb', ['F1x', 'F1y']),
      edge('C', 'Fc', ['P1']),
      edge('D', 'Fd', ['P2']),
      edge('P1', 'Fg', ['GF', 'GM']),
      edge('P2', 'Fh', ['GF', 'GM']),
    )
    const r = analyzeConsanguinity(g)
    expect(r.degreeCounts).toEqual([
      { k: 2, count: 1 },
      { k: 4, count: 1 },
    ])
  })

  it('case 13: unionsSkipped correct on a mix of valid and invalid unions', () => {
    const g = graph([
      union('F1', ['A']),
      union('F2', ['B', 'C', 'D']),
      union('F3', ['E', 'F']),
      union('F4', ['E', 'E']),
    ])
    const r = analyzeConsanguinity(g)
    expect(r.unionsEvaluated).toBe(1)
    expect(r.unionsSkipped).toBe(3)
  })

  it('case 14: graph without parent edges, valid union but k absent', () => {
    const r = analyzeConsanguinity(graph([union('F1', ['A', 'B'])]))
    expect(r.unionsEvaluated).toBe(1)
    expect(r.unionsWithCommonAncestor).toBe(0)
    expect(r.degreeCounts).toEqual([])
    expect(r.proportionPct).toBe(0)
  })

  it('case 15: union with empty personIds still evaluated', () => {
    const r = analyzeConsanguinity(
      graph(
        [union('F1', ['A', 'B'])],
        [edge('A', 'F0', ['F']), edge('B', 'F0', ['F'])],
      ),
    )
    expect(r.degreeCounts).toEqual([{ k: 2, count: 1 }])
  })
})
