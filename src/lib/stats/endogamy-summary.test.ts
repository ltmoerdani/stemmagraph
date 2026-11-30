/**
 * Test v349 phase i: endogamy summary of couples per union.
 * Mirrors contract drafts/kontrak-stg-v349-endogamy-summary,
 * at least 16 cases (18 filled in), v326 pattern.
 */
import { describe, expect, it } from 'vitest'
import { analyzeEndogamy } from './endogamy-summary'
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

/* First cousin structure: grandparent K has two children B and C,
 * each with a child (D and E). D and E marry. */
function firstCousinGraph(): FamilyGraph {
  return graph(
    [union('F1', ['D', 'E'])],
    [
      edge('B', 'F0a', ['K']),
      edge('C', 'F0b', ['K']),
      edge('D', 'F1a', ['B']),
      edge('E', 'F1b', ['C']),
    ],
  )
}

describe('analyzeEndogamy', () => {
  it('case 1: empty graph yields zero without throw', () => {
    const r = analyzeEndogamy(graph())
    expect(r).toEqual({ testable: 0, shared: 0, proportionPct: 0, maxDepth: 4 })
  })

  it('case 2: a union without 2 spouses is skipped', () => {
    const r = analyzeEndogamy(graph([union('F1', ['A'])]))
    expect(r.testable).toBe(0)
    expect(r.shared).toBe(0)
    expect(r.proportionPct).toBe(0)
  })

  it('case 3: a union with 2 different spouses and no parentage is not testable', () => {
    const r = analyzeEndogamy(graph([union('F1', ['A', 'B'])]))
    expect(r.testable).toBe(0)
    expect(r.shared).toBe(0)
    expect(r.proportionPct).toBe(0)
  })

  it('case 4: first cousins shared through a grandparent at dist 1+1=2', () => {
    const r = analyzeEndogamy(firstCousinGraph())
    expect(r.testable).toBe(1)
    expect(r.shared).toBe(1)
    expect(r.proportionPct).toBe(100)
  })

  it('case 5: distant cousins total 6 > default 4, still counted as testable', () => {
    /* D via P then K then R (dist R = 3); M via N then O then R
     * (dist R = 3). Total 6 > 4, not shared. */
    const g = graph(
      [union('F1', ['D', 'M'])],
      [
        edge('P', 'F0a', ['K']),
        edge('K', 'F0b', ['R']),
        edge('D', 'F0c', ['P']),
        edge('N', 'F0d', ['O']),
        edge('O', 'F0e', ['R']),
        edge('M', 'F0f', ['N']),
      ],
    )
    const r = analyzeEndogamy(g)
    expect(r.testable).toBe(1)
    expect(r.shared).toBe(0)
    expect(r.proportionPct).toBe(0)
    expect(r.maxDepth).toBe(4)
  })

  it('case 6: siblings who marry, dist 1+1=2 shared', () => {
    const g = graph(
      [union('F1', ['X', 'Y'])],
      [edge('X', 'F0', ['A', 'B']), edge('Y', 'F0', ['A', 'B'])],
    )
    const r = analyzeEndogamy(g)
    expect(r.testable).toBe(1)
    expect(r.shared).toBe(1)
    expect(r.proportionPct).toBe(100)
  })

  it('case 7: explicit maxDepth 2 with a pair total of 3 is not shared', () => {
     /* X is a child of A, A is a child of Z, Y is a child of Z. X-Y via Z: 2+1 = 3 > 2. */
    const g = graph(
      [union('F1', ['X', 'Y'])],
      [edge('X', 'F0a', ['A']), edge('A', 'F0c', ['Z']), edge('Y', 'F0b', ['Z'])],
    )
    const r = analyzeEndogamy(g, { maxDepth: 2 })
    expect(r.testable).toBe(1)
    expect(r.shared).toBe(0)
    expect(r.maxDepth).toBe(2)
  })

  it('case 8: maxDepth 0 throws with index', () => {
    expect(() => analyzeEndogamy(graph(), { maxDepth: 0 })).toThrow(/endogamy-summary/)
  })

  it('case 9: maxDepth -1 throws', () => {
    expect(() => analyzeEndogamy(graph(), { maxDepth: -1 })).toThrow(/maxDepth/)
  })

  it('case 10: fractional maxDepth 1.5 throws', () => {
    expect(() => analyzeEndogamy(graph(), { maxDepth: 1.5 })).toThrow(/maxDepth/)
  })

  it('case 11: string maxDepth 4 throws', () => {
    expect(() => analyzeEndogamy(graph(), { maxDepth: '4' as unknown as number })).toThrow(
      /maxDepth/,
    )
  })

  it('case 12: two testable unions, one shared, 1 of 3 = 33.3', () => {
    const g = graph(
      [
        union('F1', ['D', 'E']),
        union('F2', ['G', 'H']),
        union('F3', ['I', 'J']),
      ],
      [
        edge('B', 'F0a', ['K']),
        edge('C', 'F0b', ['K']),
        edge('D', 'F1a', ['B']),
        edge('E', 'F1b', ['C']),
        edge('G', 'F2a', ['L']),
        edge('H', 'F2b', ['M']),
        edge('I', 'F3a', ['N']),
        edge('J', 'F3b', ['O']),
      ],
    )
    const r = analyzeEndogamy(g)
    expect(r.testable).toBe(3)
    expect(r.shared).toBe(1)
    expect(r.proportionPct).toBe(33.3)
  })

  it('case 13: testable 0 yields proportionPct 0', () => {
    const r = analyzeEndogamy(graph([union('F1', ['A', 'B'])]))
    expect(r.testable).toBe(0)
    expect(r.proportionPct).toBe(0)
  })

  it('case 14: parentEdges cycle A->B->A does not crash, result deterministic', () => {
    const g = graph(
      [union('F1', ['A', 'B'])],
      [edge('A', 'F0a', ['B']), edge('B', 'F0b', ['A'])],
    )
    const r1 = analyzeEndogamy(g)
    const r2 = analyzeEndogamy(g)
    expect(r1).toEqual(r2)
    expect(r1.testable).toBe(1)
    /* dist A(B)=1, dist B(A)=1, total 2 <= 4 -> shared. */
    expect(r1.shared).toBe(1)
  })

  it('case 15: child with duplicate parents in one edge, BFS does not double', () => {
    const g = graph(
      [union('F1', ['X', 'Y'])],
      [edge('X', 'F0a', ['A', 'A', 'B']), edge('Y', 'F0b', ['A', 'B', 'B'])],
    )
    const r = analyzeEndogamy(g)
    expect(r.testable).toBe(1)
    expect(r.shared).toBe(1)
    expect(r.proportionPct).toBe(100)
  })

  it('case 16: a union with equal spouse ids is skipped without throw', () => {
    const g = graph(
      [union('F1', ['A', 'A'])],
      [edge('A', 'F0', ['B'])],
    )
    const r = analyzeEndogamy(g)
    expect(r.testable).toBe(0)
    expect(r.shared).toBe(0)
    expect(r.proportionPct).toBe(0)
  })

  it('case 17: string graph.unions throws with index', () => {
    const bad = { personIds: [], unions: 'bukan-array', parentEdges: [] }
    expect(() => analyzeEndogamy(bad as unknown as FamilyGraph)).toThrow(
      /endogamy-summary: graph\.unions/,
    )
  })

  it('case 18: empty spouse id throws', () => {
    const g = graph([union('F1', ['A', ''])], [edge('A', 'F0', ['B'])])
    expect(() => analyzeEndogamy(g)).toThrow(/spouse index 1/)
  })

  it('case 19 extra: null graph throws', () => {
    expect(() => analyzeEndogamy(null as unknown as FamilyGraph)).toThrow(
      /graph must be an object/,
    )
  })

  it('case 20 extra: parentEdges element that is not an object throws', () => {
    const bad = { personIds: [], unions: [], parentEdges: [42] }
    expect(() => analyzeEndogamy(bad as unknown as FamilyGraph)).toThrow(
      /parentEdges index 0/,
    )
  })
})
