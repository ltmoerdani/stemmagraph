import { describe, expect, it } from 'vitest'

import { computeDescendantDepth } from './descendant-depth'
import type { DescendantEdge } from './descendant-depth'

function e(childId: string, parentId: string): DescendantEdge {
  return { childId, parentId }
}

function chain(nodes: number): DescendantEdge[] {
  const edges: DescendantEdge[] = []
  for (let i = 0; i < nodes - 1; i += 1) {
    edges.push(e(`n${i + 1}`, `n${i}`))
  }
  return edges
}

describe('computeDescendantDepth v357 phase i', () => {
  it('case 1: empty edges, single distribution depth 0 count 0, capped false', () => {
    const result = computeDescendantDepth([])
    expect(result.maxDepth).toBe(0)
    expect(result.distribution).toEqual([{ depth: 0, count: 0 }])
    expect(result.capped).toBe(false)
    expect(result.nodeCount).toBe(0)
  })

  it('case 2: one parent-child pair, parent depth 1 child depth 0', () => {
    const result = computeDescendantDepth([e('b', 'a')])
    expect(result.maxDepth).toBe(1)
    expect(result.nodeCount).toBe(2)
    expect(result.capped).toBe(false)
    expect(result.distribution).toEqual([
      { depth: 0, count: 1 },
      { depth: 1, count: 1 },
    ])
  })

  it('case 3: three generation chain, top depth 2', () => {
    const result = computeDescendantDepth([e('b', 'a'), e('c', 'b')])
    expect(result.maxDepth).toBe(2)
    expect(result.nodeCount).toBe(3)
    expect(result.distribution).toEqual([
      { depth: 0, count: 1 },
      { depth: 1, count: 1 },
      { depth: 2, count: 1 },
    ])
  })

  it('case 4: four generation chain with maxDepth 3, top clamped capped true', () => {
    const result = computeDescendantDepth([e('b', 'a'), e('c', 'b'), e('d', 'c')], {
      maxDepth: 3,
    })
    expect(result.maxDepth).toBe(3)
    expect(result.capped).toBe(true)
    expect(result.distribution).toEqual([
      { depth: 0, count: 1 },
      { depth: 1, count: 1 },
      { depth: 2, count: 1 },
      { depth: 3, count: 1 },
    ])
  })

  it('case 5: pedigree collapse, two paths of different length take the longest', () => {
    // d is a child of c (the long chain) and also a child of a (the short path)
    const result = computeDescendantDepth([
      e('b', 'a'),
      e('c', 'b'),
      e('d', 'c'),
      e('d', 'a'),
    ])
    expect(result.maxDepth).toBe(3)
    expect(result.distribution).toEqual([
      { depth: 0, count: 1 },
      { depth: 1, count: 1 },
      { depth: 2, count: 1 },
      { depth: 3, count: 1 },
    ])
  })

  it('case 6: diamond with two paths of equal length', () => {
    const result = computeDescendantDepth([
      e('b', 'a'),
      e('c', 'a'),
      e('d', 'b'),
      e('d', 'c'),
    ])
    expect(result.maxDepth).toBe(2)
    expect(result.distribution).toEqual([
      { depth: 0, count: 1 },
      { depth: 1, count: 2 },
      { depth: 2, count: 1 },
    ])
  })

  it('case 7: multi-child takes the maximum', () => {
    const result = computeDescendantDepth([e('b', 'a'), e('c', 'a'), e('d', 'b')])
    expect(result.maxDepth).toBe(2)
    expect(result.distribution).toEqual([
      { depth: 0, count: 2 },
      { depth: 1, count: 1 },
      { depth: 2, count: 1 },
    ])
  })

  it('case 8: node that is only a parent, without parents of its own, enters the histogram', () => {
    const result = computeDescendantDepth([e('b', 'a')])
    expect(result.nodeCount).toBe(2)
    const depthOne = result.distribution.find((entry) => entry.depth === 1)
    expect(depthOne?.count).toBe(1)
  })

  it('case 9: duplicate edges deduped before analysis', () => {
    const result = computeDescendantDepth([e('b', 'a'), e('b', 'a'), e('b', 'a')])
    expect(result.nodeCount).toBe(2)
    expect(result.distribution).toEqual([
      { depth: 0, count: 1 },
      { depth: 1, count: 1 },
    ])
  })

  it('case 10: two node cycle clamped capped true', () => {
    const result = computeDescendantDepth([e('b', 'a'), e('a', 'b')])
    expect(result.capped).toBe(true)
    expect(result.maxDepth).toBe(100)
    expect(result.nodeCount).toBe(2)
    const deepest = result.distribution.find((entry) => entry.depth === 100)
    expect(deepest?.count).toBe(2)
  })

  it('case 11: three node cycle clamped capped true', () => {
    const result = computeDescendantDepth([e('b', 'a'), e('c', 'b'), e('a', 'c')])
    expect(result.capped).toBe(true)
    expect(result.maxDepth).toBe(100)
    expect(result.nodeCount).toBe(3)
  })

  it('case 12: a valid 101 node chain just touches the cap, capped true', () => {
    const result = computeDescendantDepth(chain(101))
    expect(result.maxDepth).toBe(100)
    expect(result.capped).toBe(true)
    expect(result.nodeCount).toBe(101)
    const deepest = result.distribution.find((entry) => entry.depth === 100)
    expect(deepest?.count).toBe(1)
  })

  it('case 13: 150 node chain clamped at cap 100', () => {
    const result = computeDescendantDepth(chain(150))
    expect(result.maxDepth).toBe(100)
    expect(result.capped).toBe(true)
    expect(result.nodeCount).toBe(150)
    expect(result.distribution).toHaveLength(101)
    const deepest = result.distribution.find((entry) => entry.depth === 100)
    expect(deepest?.count).toBe(50)
  })

  it('case 14: custom maxDepth 3 moves the clamp point', () => {
    const result = computeDescendantDepth(chain(5), { maxDepth: 3 })
    expect(result.maxDepth).toBe(3)
    expect(result.capped).toBe(true)
    expect(result.distribution).toEqual([
      { depth: 0, count: 1 },
      { depth: 1, count: 1 },
      { depth: 2, count: 1 },
      { depth: 3, count: 2 },
    ])
  })

  it('case 15: maxDepth 0 throws an Error with index', () => {
    expect(() => computeDescendantDepth([], { maxDepth: 0 })).toThrowError(
      'descendant-depth[options]: maxDepth must be an integer >= 1',
    )
  })

  it('case 16: empty childId string throws an Error with index', () => {
    expect(() => computeDescendantDepth([e('', 'a')])).toThrowError(
      'descendant-depth[0]: childId and parentId must be non-empty strings',
    )
  })

  it('case 17: non-object entry throws an Error with index', () => {
    expect(() => computeDescendantDepth([null as unknown as DescendantEdge])).toThrowError(
      'descendant-depth[0]: edge is not an object',
    )
  })

  it('case 18: determinism, shuffled input order does not change the result', () => {
    const edges = [
      e('b', 'a'),
      e('c', 'a'),
      e('d', 'b'),
      e('d', 'c'),
      e('f', 'd'),
      e('g', 'e'),
      e('e', 'c'),
    ]
    const shuffled = [...edges].reverse()
    const first = computeDescendantDepth(edges)
    const second = computeDescendantDepth(shuffled)
    expect(first).toEqual(second)
    expect(first.maxDepth).toBe(3)
    expect(first.distribution).toEqual([
      { depth: 0, count: 2 },
      { depth: 1, count: 2 },
      { depth: 2, count: 2 },
      { depth: 3, count: 1 },
    ])
  })
})
