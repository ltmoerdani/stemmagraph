import { describe, expect, it } from 'vitest'
import { buildKinshipGraph, type ChildLink, type KinshipGraph } from './kinship'
import type { PartnerRelation } from './relationship'
import { resolveKinshipPath } from './kinship-path'

function pr(a: string, b: string): PartnerRelation {
  return { partners: [a, b], type: 'PARTNER' }
}

/** Biological child-parent link (PEDI BIRTH) for graph fixtures. */
function cl(childId: string, parentId: string): ChildLink {
  return { childId, parentId, type: 'BIRTH' }
}

/**
 * Small graph: node "saya" is married, has parents bapak and ibu; bapak and ibu have
 * another child adik. Bapak has parent kakek. Bapak has a second wife
 * istri_bapak (my wife's in-law via the saya-istri-bapak path).
 */
function graphKecil(): KinshipGraph {
  return buildKinshipGraph(
    ['saya', 'istri', 'bapak', 'ibu', 'adik', 'kakek', 'istri_bapak'],
    [
      pr('saya', 'istri'),
      pr('bapak', 'ibu'),
      pr('bapak', 'istri_bapak'),
    ],
    [
      cl('saya', 'bapak'),
      cl('saya', 'ibu'),
      cl('adik', 'bapak'),
      cl('adik', 'ibu'),
      cl('bapak', 'kakek'),
    ],
  )
}

/**
 * Cousin graph: ortu and om are siblings (children of kakek); saya is
 * ortu's child, anak_om is om's child. The path from saya to anak_om: up to ortu,
 * sibling om, down to anak_om (a collateral up-down).
 */
function graphSepupu(): KinshipGraph {
  return buildKinshipGraph(
    ['saya', 'ortu', 'om', 'anak_om', 'kakek_sepupu'],
    [pr('ortu', 'tante')],
    [
      cl('saya', 'ortu'),
      cl('ortu', 'kakek_sepupu'),
      cl('om', 'kakek_sepupu'),
      cl('anak_om', 'om'),
    ],
  )
}

function graphDuaPohon(): KinshipGraph {
  return buildKinshipGraph(
    ['a1', 'a2', 'b1', 'b2'],
    [],
    [
      cl('a2', 'a1'),
      cl('b2', 'b1'),
    ],
  )
}

describe('resolveKinshipPath', () => {
  it('case 1: self identity, self hop, returns "langsung"', () => {
    const r = resolveKinshipPath(graphKecil(), 'saya', 'saya')
    expect(r.found).toBe(true)
    expect(r.hops).toEqual([{ personId: 'saya', kind: 'self' }])
    expect(r.linearity).toBe('langsung')
  })

  it('case 2: direct parent, one upward hop', () => {
    const r = resolveKinshipPath(graphKecil(), 'saya', 'bapak')
    expect(r.found).toBe(true)
    expect(r.hops).toEqual([{ personId: 'bapak', kind: 'parent' }])
    expect(r.linearity).toBe('naik')
  })

  it('case 3: direct child, one downward hop (adik)', () => {
    // graphKecil has no child for saya, so use the bapak-to-adik path
    // via a direct descent.
    const r = resolveKinshipPath(graphKecil(), 'bapak', 'adik')
    expect(r.found).toBe(true)
    expect(r.hops).toEqual([{ personId: 'adik', kind: 'child' }])
    expect(r.linearity).toBe('turun')
  })

  it('case 4: direct partner, afinal', () => {
    const r = resolveKinshipPath(graphKecil(), 'saya', 'istri')
    expect(r.found).toBe(true)
    expect(r.hops).toEqual([{ personId: 'istri', kind: 'partner' }])
    expect(r.linearity).toBe('afinal')
  })

  it('case 5: explicit sibling, one hop, returns "langsung"', () => {
    const r = resolveKinshipPath(graphKecil(), 'saya', 'adik')
    expect(r.found).toBe(true)
    expect(r.hops).toEqual([{ personId: 'adik', kind: 'sibling' }])
    expect(r.linearity).toBe('langsung')
  })

  it('case 6: grandparent, two upward hops', () => {
    const r = resolveKinshipPath(graphKecil(), 'saya', 'kakek')
    expect(r.found).toBe(true)
    expect(r.hops).toEqual([
      { personId: 'bapak', kind: 'parent' },
      { personId: 'kakek', kind: 'parent' },
    ])
    expect(r.linearity).toBe('naik')
  })

  it('case 7: long afinal path from istri to istri_bapak, afinal', () => {
    // Path: istri -> saya (partner) -> bapak (parent) -> istri_bapak
    // (partner). It contains a partner hop, hence afinal.
    const r = resolveKinshipPath(graphKecil(), 'istri', 'istri_bapak')
    expect(r.found).toBe(true)
    expect(r.hops).toEqual([
      { personId: 'saya', kind: 'partner' },
      { personId: 'bapak', kind: 'parent' },
      { personId: 'istri_bapak', kind: 'partner' },
    ])
    expect(r.linearity).toBe('afinal')
  })

  it('case 8: cousin shortest path, 3 collateral hops, returns "langsung"', () => {
    const r = resolveKinshipPath(graphSepupu(), 'saya', 'anak_om')
    expect(r.found).toBe(true)
    expect(r.hops).toHaveLength(3)
    expect(r.hops[0]).toEqual({ personId: 'ortu', kind: 'parent' })
    expect(r.hops[1]).toEqual({ personId: 'om', kind: 'sibling' })
    expect(r.hops[2]).toEqual({ personId: 'anak_om', kind: 'child' })
    expect(r.linearity).toBe('langsung')
  })

  it('case 9: two separate trees are unreachable', () => {
    const r = resolveKinshipPath(graphDuaPohon(), 'a2', 'b2')
    expect(r.found).toBe(false)
    expect(r.hops).toEqual([])
    expect(r.linearity).toBe('langsung')
  })

  it('case 10: personId not in the graph, found false', () => {
    const r = resolveKinshipPath(graphKecil(), 'saya', 'hantu')
    expect(r.found).toBe(false)
    expect(r.hops).toEqual([])
  })

  it('case 11: tie-break determinism, two calls stable', () => {
    const g = graphSepupu()
    const r1 = resolveKinshipPath(g, 'saya', 'anak_om')
    const r2 = resolveKinshipPath(g, 'saya', 'anak_om')
    expect(r1).toEqual(r2)
    // tie-break: the path via sibling ortu-om is chosen in stable ID order
    expect(r1.hops.map((h) => h.personId)).toEqual([
      'ortu',
      'om',
      'anak_om',
    ])
  })

  it('case 12: fake circular child-parent cycle, depth guard', () => {
    const g = buildKinshipGraph(
      ['x', 'y'],
      [],
      [
        cl('y', 'x'),
        cl('x', 'y'),
      ],
    )
    // x and y are each other's child-parent: the x-to-y path still finds 1 hop, and
    // the call finishes without an infinite loop (depth guard).
    const r = resolveKinshipPath(g, 'x', 'y')
    expect(r.found).toBe(true)
    expect(r.hops).toEqual([{ personId: 'y', kind: 'child' }])
  })

  it('case 13: a partner hop in the middle of an ascending chain stays afinal', () => {
    // saya to istri_bapak: saya -> istri? no path; the path saya
    // -> bapak (parent) -> istri_bapak (partner) contains a partner.
    const r = resolveKinshipPath(graphKecil(), 'saya', 'istri_bapak')
    expect(r.found).toBe(true)
    expect(r.hops).toEqual([
      { personId: 'bapak', kind: 'parent' },
      { personId: 'istri_bapak', kind: 'partner' },
    ])
    expect(r.linearity).toBe('afinal')
  })

  it('case 14: origin not in the graph, found false without throwing', () => {
    const r = resolveKinshipPath(graphKecil(), 'tak_ada', 'saya')
    expect(r.found).toBe(false)
    expect(r.hops).toEqual([])
  })
})
