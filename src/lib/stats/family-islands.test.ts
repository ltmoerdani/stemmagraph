import { describe, expect, it } from 'vitest'

import { computeFamilyIslands } from './family-islands'
import type { ParentageEdge } from './family-islands'

function e(childId: string, parentId: string): ParentageEdge {
  return { childId, parentId }
}

function chain(nodes: number): ParentageEdge[] {
  const edges: ParentageEdge[] = []
  for (let i = 0; i < nodes - 1; i += 1) {
    edges.push(e(`n${i + 1}`, `n${i}`))
  }
  return edges
}

describe('computeFamilyIslands v358 phase i', () => {
  it('case 1: empty edges, islandCount 0, empty distribution, largest 0', () => {
    const result = computeFamilyIslands([])
    expect(result.islandCount).toBe(0)
    expect(result.largestIslandSize).toBe(0)
    expect(result.distribution).toEqual([])
    expect(result.nodeCount).toBe(0)
  })

  it('case 2: one island with two nodes', () => {
    const result = computeFamilyIslands([e('b', 'a')])
    expect(result.islandCount).toBe(1)
    expect(result.largestIslandSize).toBe(2)
    expect(result.distribution).toEqual([{ size: 2, count: 1 }])
    expect(result.nodeCount).toBe(2)
  })

  it('case 3: one island, a 4 node chain', () => {
    const result = computeFamilyIslands(chain(4))
    expect(result.islandCount).toBe(1)
    expect(result.largestIslandSize).toBe(4)
    expect(result.distribution).toEqual([{ size: 4, count: 1 }])
    expect(result.nodeCount).toBe(4)
  })

  it('case 4: two separate islands', () => {
    const result = computeFamilyIslands([e('b', 'a'), e('d', 'c')])
    expect(result.islandCount).toBe(2)
    expect(result.largestIslandSize).toBe(2)
    expect(result.distribution).toEqual([{ size: 2, count: 2 }])
    expect(result.nodeCount).toBe(4)
  })

  it('case 5: transitive connectivity chain, 5 nodes in one island', () => {
    const result = computeFamilyIslands(chain(5))
    expect(result.islandCount).toBe(1)
    expect(result.largestIslandSize).toBe(5)
    expect(result.nodeCount).toBe(5)
  })

  it('case 6: parentage diamond, one island with 4 nodes', () => {
    const result = computeFamilyIslands([
      e('p1', 'g'),
      e('p2', 'g'),
      e('c', 'p1'),
      e('c', 'p2'),
    ])
    expect(result.islandCount).toBe(1)
    expect(result.largestIslandSize).toBe(4)
    expect(result.distribution).toEqual([{ size: 4, count: 1 }])
    expect(result.nodeCount).toBe(4)
  })

  it('case 7: a shared child of two parents joins two origins into one island', () => {
    const result = computeFamilyIslands([
      e('ayah', 'kakekAyah'),
      e('ibu', 'kakekIbu'),
      e('anak', 'ayah'),
      e('anak', 'ibu'),
    ])
    expect(result.islandCount).toBe(1)
    expect(result.largestIslandSize).toBe(5)
    expect(result.distribution).toEqual([{ size: 5, count: 1 }])
    expect(result.nodeCount).toBe(5)
  })

  it('case 8: duplicate edges deduped, the result stays one island with two nodes', () => {
    const result = computeFamilyIslands([e('b', 'a'), e('b', 'a')])
    expect(result.islandCount).toBe(1)
    expect(result.largestIslandSize).toBe(2)
    expect(result.nodeCount).toBe(2)
    expect(result.distribution).toEqual([{ size: 2, count: 1 }])
  })

  it('case 9: opposite direction edges treated as one undirected edge', () => {
    const result = computeFamilyIslands([e('b', 'a'), e('a', 'b')])
    expect(result.islandCount).toBe(1)
    expect(result.largestIslandSize).toBe(2)
    expect(result.nodeCount).toBe(2)
  })

  it('case 10: shuffled input order stays deterministic', () => {
    const edgesA = [
      e('anak', 'ayah'),
      e('anak', 'ibu'),
      e('ayah', 'kakekAyah'),
      e('ibu', 'kakekIbu'),
    ]
    const edgesB = [
      e('ibu', 'kakekIbu'),
      e('anak', 'ayah'),
      e('ayah', 'kakekAyah'),
      e('anak', 'ibu'),
    ]
    expect(computeFamilyIslands(edgesA)).toEqual(computeFamilyIslands(edgesB))
  })

  it('case 11: empty childId string throws an Error with index 0', () => {
    expect(() => computeFamilyIslands([e('', 'a')])).toThrowError(
      /family-islands\[0\]/,
    )
  })

  it('case 12: empty parentId string throws an Error with index 0', () => {
    expect(() => computeFamilyIslands([e('a', '')])).toThrowError(
      /family-islands\[0\]/,
    )
  })

  it('case 13: non-object entry throws an Error with index', () => {
    const edges = ['bukan objek'] as unknown as ParentageEdge[]
    expect(() => computeFamilyIslands(edges)).toThrowError(
      /family-islands\[0\]/,
    )
  })

  it('case 14: non-array edges throws an Error', () => {
    const edges = 'bukan array' as unknown as ParentageEdge[]
    expect(() => computeFamilyIslands(edges)).toThrowError(
      /family-islands\[0\]/,
    )
  })

  it('case 15: islands of size 3 and size 2, distribution ascending', () => {
    const result = computeFamilyIslands([
      e('n2', 'n1'),
      e('n3', 'n2'),
      e('b', 'a'),
    ])
    expect(result.islandCount).toBe(2)
    expect(result.largestIslandSize).toBe(3)
    expect(result.distribution).toEqual([
      { size: 2, count: 1 },
      { size: 3, count: 1 },
    ])
    expect(result.nodeCount).toBe(5)
  })

  it('case 16: 200 nodes in one chain, one island with nodeCount 200', () => {
    const result = computeFamilyIslands(chain(200))
    expect(result.islandCount).toBe(1)
    expect(result.largestIslandSize).toBe(200)
    expect(result.distribution).toEqual([{ size: 200, count: 1 }])
    expect(result.nodeCount).toBe(200)
  })

  it('case 17: non-string childId throws an Error with index 0', () => {
    const edges = [{ childId: 123, parentId: 'a' }] as unknown as ParentageEdge[]
    expect(() => computeFamilyIslands(edges)).toThrowError(
      /family-islands\[0\]/,
    )
  })

  it('case 18: non-string parentId throws an Error with index 0', () => {
    const edges = [{ childId: 'a', parentId: null }] as unknown as ParentageEdge[]
    expect(() => computeFamilyIslands(edges)).toThrowError(
      /family-islands\[0\]/,
    )
  })

  it('case 19: an invalid entry at index 1 is reported with index 1', () => {
    const edges = [e('b', 'a'), { childId: '', parentId: 'x' }] as ParentageEdge[]
    expect(() => computeFamilyIslands(edges)).toThrowError(
      /family-islands\[1\]/,
    )
  })
})
