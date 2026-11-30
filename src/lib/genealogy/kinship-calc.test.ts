import { describe, expect, it } from 'vitest'
import {
  buildKinshipGraph,
  type ChildLink,
  type KinshipGraph,
} from './kinship'
import { makePartnerRelation } from './relationship'
import { canonicalRelationship, listRelationships } from './kinship-calc'

function link(childId: string, parentId: string): ChildLink {
  return { childId, parentId, type: 'BIRTH' }
}

/** Four-generation chain: P1 parent of P2, P2 parent of P3, P3 parent of P4. */
function chainGraph(): KinshipGraph {
  return buildKinshipGraph(
    ['P1', 'P2', 'P3', 'P4'],
    [],
    [link('P2', 'P1'), link('P3', 'P2'), link('P4', 'P3')],
  )
}

describe('canonicalRelationship', () => {
  it('self: same person, depth 0', () => {
    const g = chainGraph()
    expect(canonicalRelationship(g, 'P2', 'P2')).toEqual({
      kind: 'self',
      depth: 0,
    })
  })

  it('parent: toId is a parent of fromId', () => {
    const g = chainGraph()
    expect(canonicalRelationship(g, 'P2', 'P1')).toEqual({
      kind: 'parent',
      depth: 1,
    })
  })

  it('child: toId is a child of fromId', () => {
    const g = chainGraph()
    expect(canonicalRelationship(g, 'P1', 'P2')).toEqual({
      kind: 'child',
      depth: 1,
    })
  })

  it('partner: both directions, childless couple', () => {
    const g = buildKinshipGraph(
      ['A', 'B'],
      [makePartnerRelation('A', 'B')],
      [],
    )
    expect(canonicalRelationship(g, 'A', 'B')).toEqual({
      kind: 'partner',
      depth: 1,
    })
    expect(canonicalRelationship(g, 'B', 'A')).toEqual({
      kind: 'partner',
      depth: 1,
    })
  })

  it('sibling: share one parent', () => {
    const g = buildKinshipGraph(
      ['Ayah', 'S1', 'S2'],
      [],
      [link('S1', 'Ayah'), link('S2', 'Ayah')],
    )
    expect(canonicalRelationship(g, 'S1', 'S2')).toEqual({
      kind: 'sibling',
      depth: 1,
    })
  })

  it('grandparent: grandparent two generations up', () => {
    const g = chainGraph()
    expect(canonicalRelationship(g, 'P3', 'P1')).toEqual({
      kind: 'grandparent',
      depth: 2,
    })
  })

  it('grandchild: grandchild two generations down', () => {
    const g = chainGraph()
    expect(canonicalRelationship(g, 'P1', 'P3')).toEqual({
      kind: 'grandchild',
      depth: 2,
    })
  })

  it('parent-sibling: uncle or aunt, sibling of the father', () => {
    const g = buildKinshipGraph(
      ['Kakek', 'Ayah', 'Om', 'Anak'],
      [],
      [link('Ayah', 'Kakek'), link('Om', 'Kakek'), link('Anak', 'Ayah')],
    )
    expect(canonicalRelationship(g, 'Anak', 'Om')).toEqual({
      kind: 'parent-sibling',
      depth: 2,
    })
  })

  it('sibling-child: nephew or niece from the uncle\'s perspective', () => {
    const g = buildKinshipGraph(
      ['Kakek', 'Ayah', 'Om', 'Anak'],
      [],
      [link('Ayah', 'Kakek'), link('Om', 'Kakek'), link('Anak', 'Ayah')],
    )
    expect(canonicalRelationship(g, 'Om', 'Anak')).toEqual({
      kind: 'sibling-child',
      depth: 2,
    })
  })

  it('cousin: two cousins, children of parent siblings, depth 2', () => {
    const g = buildKinshipGraph(
      ['Kakek', 'A1', 'A2', 'C1', 'C2'],
      [],
      [
        link('A1', 'Kakek'),
        link('A2', 'Kakek'),
        link('C1', 'A1'),
        link('C2', 'A2'),
      ],
    )
    expect(canonicalRelationship(g, 'C1', 'C2')).toEqual({
      kind: 'cousin',
      depth: 2,
    })
  })

  it('ancestor depth 3: great-grandparent three generations up', () => {
    const g = chainGraph()
    expect(canonicalRelationship(g, 'P4', 'P1')).toEqual({
      kind: 'ancestor',
      depth: 3,
    })
  })

  it('descendant depth 3: great-grandchild three generations down', () => {
    const g = chainGraph()
    expect(canonicalRelationship(g, 'P1', 'P4')).toEqual({
      kind: 'descendant',
      depth: 3,
    })
  })

  it('partner outranks sibling when one person fits two categories', () => {
    // P1 and P2 are partners and also both children of P3 (structurally valid).
    const g = buildKinshipGraph(
      ['P1', 'P2', 'P3'],
      [makePartnerRelation('P1', 'P2')],
      [link('P1', 'P3'), link('P2', 'P3')],
    )
    expect(canonicalRelationship(g, 'P1', 'P2')).toEqual({
      kind: 'partner',
      depth: 1,
    })
  })

  it('a cyclic graph does not hang and stays unrelated to a person outside the component', () => {
    const g = buildKinshipGraph(
      ['X', 'Y', 'Z'],
      [],
      [link('Y', 'X'), link('X', 'Y')],
    )
    const result = canonicalRelationship(g, 'X', 'Z')
    expect(result).toEqual({ kind: 'unrelated' })
    expect('depth' in result).toBe(false)
  })

  it('unrelated: two persons with no connection at all', () => {
    const g = buildKinshipGraph(['A', 'B'], [], [])
    expect(canonicalRelationship(g, 'A', 'B')).toEqual({
      kind: 'unrelated',
    })
  })
})

describe('listRelationships', () => {
  it('covers partner, parent, grandparent, parent-sibling, and cousin together', () => {
    const g = buildKinshipGraph(
      ['Kakek', 'Nenek', 'A1', 'A2', 'C1', 'C2'],
      [makePartnerRelation('Kakek', 'Nenek')],
      [
        link('A1', 'Kakek'),
        link('A2', 'Kakek'),
        link('C1', 'A1'),
        link('C2', 'A2'),
      ],
    )
    const list = listRelationships(g, 'C1')
    const byId = new Map(list.map((r) => [r.personId, r]))

    expect(byId.get('A1')).toEqual({ personId: 'A1', kind: 'parent', depth: 1 })
    expect(byId.get('C2')).toEqual({ personId: 'C2', kind: 'cousin', depth: 2 })
    expect(byId.get('A2')).toEqual({
      personId: 'A2',
      kind: 'parent-sibling',
      depth: 2,
    })
    expect(byId.get('Kakek')).toEqual({
      personId: 'Kakek',
      kind: 'grandparent',
      depth: 2,
    })
    // Nenek: Kakek's partner WITHOUT her own child link. Design decision
    // v136-i: parentage is purely explicit via childLinks, a partner does not
    // inherit the parent role, so canonicalRelationship counts her as
    // unrelated even though the listRelationships BFS still reaches her.
    expect(byId.get('Nenek')).toEqual({
      personId: 'Nenek',
      kind: 'unrelated',
      depth: Number.MAX_SAFE_INTEGER,
    })
  })

  it('deterministic order: depth ascending then personId alphabetical', () => {
    const g = buildKinshipGraph(
      ['Ayah', 'Budi', 'Ade'],
      [],
      [link('Budi', 'Ayah'), link('Ade', 'Ayah')],
    )
    const list = listRelationships(g, 'Budi')
    expect(list).toEqual([
      { personId: 'Ade', kind: 'sibling', depth: 1 },
      { personId: 'Ayah', kind: 'parent', depth: 1 },
    ])
  })

  it('the person themself is excluded from the result', () => {
    const g = buildKinshipGraph(['A'], [], [])
    expect(listRelationships(g, 'A')).toEqual([])
  })
})
