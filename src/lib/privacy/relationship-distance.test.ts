import { describe, expect, it } from 'vitest'
import {
  calculateRelationshipDistance,
  DEFAULT_RELATIONSHIP_DISTANCE_LIMIT,
  RELATIONSHIP_DISTANCE_MAX_STEPS,
  type RelationshipDistanceEdge,
} from './relationship-privacy'

/**
 * v441 STG Relationship Privacy phase 1 (AC1 + AC5): minimum relationship
 * distance between two members on the family graph, bidirectional BFS with a
 * separate visited set per direction and a 12-step guard.
 *
 * The relationship row direction follows viewer-relation.ts: type 'parent' =
 * memberId is the parent of relatedId; 'child' = inverse; 'spouse' and
 * 'sibling' are symmetric. The graph is treated as undirected for distance.
 */

function rel(memberId: string, relatedId: string, type: string): RelationshipDistanceEdge {
  return { memberId, relatedId, type }
}

/** Linear chain of nEdge edges, nodes n0..nEdge. */
function chain(nEdge: number): RelationshipDistanceEdge[] {
  const out: RelationshipDistanceEdge[] = []
  for (let i = 0; i < nEdge; i++) out.push(rel(`n${i}`, `n${i + 1}`, 'parent'))
  return out
}

describe('calculateRelationshipDistance (v441 phase 1)', () => {
  it('1. distance 0: self, even with no relationships at all', () => {
    expect(calculateRelationshipDistance([], 'a', 'a')).toBe(0)
    const rels = [rel('a', 'b', 'spouse')]
    expect(calculateRelationshipDistance(rels, 'a', 'a')).toBe(0)
  })

  it('2. distance 1: parent (type parent, memberId is the parent side)', () => {
    const rels = [rel('ayah', 'anak', 'parent')]
    expect(calculateRelationshipDistance(rels, 'ayah', 'anak')).toBe(1)
    expect(calculateRelationshipDistance(rels, 'anak', 'ayah')).toBe(1)
  })

  it('3. distance 1: child (type child, the parent inverse)', () => {
    const rels = [rel('anak', 'ortu', 'child')]
    expect(calculateRelationshipDistance(rels, 'anak', 'ortu')).toBe(1)
    expect(calculateRelationshipDistance(rels, 'ortu', 'anak')).toBe(1)
  })

  it('4. distance 1: spouse (symmetric)', () => {
    const rels = [rel('suami', 'istri', 'spouse')]
    expect(calculateRelationshipDistance(rels, 'suami', 'istri')).toBe(1)
    expect(calculateRelationshipDistance(rels, 'istri', 'suami')).toBe(1)
  })

  it('5. distance 2: grandparent to grandchild over two parent edges', () => {
    const rels = [rel('kakek', 'ortu', 'parent'), rel('ortu', 'cucu', 'parent')]
    expect(calculateRelationshipDistance(rels, 'kakek', 'cucu')).toBe(2)
    expect(calculateRelationshipDistance(rels, 'cucu', 'kakek')).toBe(2)
  })

  it('6. distance 2: siblings through the same parent, and an explicit sibling at distance 1', () => {
    const viaParent = [rel('ortu', 'anak1', 'parent'), rel('ortu', 'anak2', 'parent')]
    expect(calculateRelationshipDistance(viaParent, 'anak1', 'anak2')).toBe(2)
    const explicitSibling = [rel('anak1', 'anak2', 'sibling')]
    expect(calculateRelationshipDistance(explicitSibling, 'anak1', 'anak2')).toBe(1)
  })

  it('7. beyond N: distance 3 is computed and greater than DEFAULT_RELATIONSHIP_DISTANCE_LIMIT', () => {
    const rels = chain(3)
    const d = calculateRelationshipDistance(rels, 'n0', 'n3')
    expect(d).toBe(3)
    // Beyond-limit category for the server wiring: null or > N.
    expect(d === null || d > DEFAULT_RELATIONSHIP_DISTANCE_LIMIT).toBe(true)
    expect(DEFAULT_RELATIONSHIP_DISTANCE_LIMIT).toBe(2)
  })

  it('8. a marriage cycle among relatives finishes without hanging', () => {
    // Cycle: A is the parent of B, B is the spouse of C, C is the parent of A.
    const cyclic: RelationshipDistanceEdge[] = [
      rel('A', 'B', 'parent'),
      rel('B', 'C', 'spouse'),
      rel('C', 'A', 'parent'),
    ]
    expect(calculateRelationshipDistance(cyclic, 'A', 'B')).toBe(1)
    expect(calculateRelationshipDistance(cyclic, 'A', 'C')).toBe(1)
    expect(calculateRelationshipDistance(cyclic, 'B', 'C')).toBe(1)
    // A longer route around the cycle is not chosen (minimum).
    expect(calculateRelationshipDistance(cyclic, 'A', 'A')).toBe(0)
  })

  it('9. a large cyclic graph with a distance inside the guard is still correct', () => {
    // Two parallel paths from X to Y: a short direct one and a long one looping
    // through a closed cycle; the result must be the minimum distance.
    const ring: RelationshipDistanceEdge[] = []
    const size = 10
    for (let i = 0; i < size; i++) {
      ring.push(rel(`r${i}`, `r${(i + 1) % size}`, 'parent'))
    }
    expect(calculateRelationshipDistance(ring, 'r0', 'r1')).toBe(1)
    expect(calculateRelationshipDistance(ring, 'r0', 'r5')).toBe(5)
    expect(calculateRelationshipDistance(ring, 'r0', 'r9')).toBe(1)
  })

  it('10. a non-connected component yields not connected (null)', () => {
    const rels = [rel('a', 'b', 'spouse'), rel('x', 'y', 'parent')]
    expect(calculateRelationshipDistance(rels, 'a', 'x')).toBeNull()
    expect(calculateRelationshipDistance(rels, 'b', 'y')).toBeNull()
  })

  it('11. a null or unknown id in the graph yields null', () => {
    const rels = [rel('a', 'b', 'spouse')]
    expect(calculateRelationshipDistance(rels, null, 'b')).toBeNull()
    expect(calculateRelationshipDistance(rels, 'a', undefined)).toBeNull()
    expect(calculateRelationshipDistance(rels, 'a', 'asing')).toBeNull()
    expect(calculateRelationshipDistance(rels, 'asing', 'b')).toBeNull()
    expect(calculateRelationshipDistance([], 'a', 'b')).toBeNull()
  })

  it('12. 12-step guard: a 13-edge chain is treated as not connected', () => {
    expect(RELATIONSHIP_DISTANCE_MAX_STEPS).toBe(12)
    // A 12-edge chain = distance 12, still exactly at the guard.
    expect(calculateRelationshipDistance(chain(12), 'n0', 'n12')).toBe(12)
    // A 13-edge chain = distance 13, past the guard: not connected.
    expect(calculateRelationshipDistance(chain(13), 'n0', 'n13')).toBeNull()
    // A much longer chain is also null and finishes fast.
    expect(calculateRelationshipDistance(chain(50), 'n0', 'n50')).toBeNull()
  })

  it('13. the guard also applies when the maxSteps argument is smaller', () => {
    expect(calculateRelationshipDistance(chain(5), 'n0', 'n5', 3)).toBeNull()
    expect(calculateRelationshipDistance(chain(3), 'n0', 'n3', 3)).toBe(3)
  })

  it('14. duplicated relationships and self-loop edges do not break the result', () => {
    const rels = [
      rel('a', 'b', 'spouse'),
      rel('a', 'b', 'spouse'),
      rel('a', 'a', 'parent'),
      rel('b', 'c', 'parent'),
    ]
    expect(calculateRelationshipDistance(rels, 'a', 'c')).toBe(2)
  })
})
