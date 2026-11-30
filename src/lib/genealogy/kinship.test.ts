import { describe, expect, it } from 'vitest'
import {
  buildKinshipGraph,
  makePartnerRelation,
  type ChildLink,
} from './kinship'

function link(
  childId: string,
  parentId: string,
  type: ChildLink['type'] = 'BIRTH',
): ChildLink {
  return { childId, parentId, type }
}

describe('buildKinshipGraph', () => {
  it('case 1: a child with two parents, one BIRTH one ADOPTED', () => {
    const g = buildKinshipGraph(
      ['anak', 'ayah', 'ibuAngkat'],
      [],
      [link('anak', 'ayah', 'BIRTH'), link('anak', 'ibuAngkat', 'ADOPTED')],
    )
    expect(g.parentsOf('anak').sort()).toEqual(['ayah', 'ibuAngkat'])
    expect(g.childrenOf('ayah')).toEqual(['anak'])
    expect(g.childrenOf('ibuAngkat')).toEqual(['anak'])
  })

  it('case 2: siblings via a shared parent, a child of a different mother is still a half-sibling', () => {
    const g = buildKinshipGraph(
      ['a1', 'a2', 'ibu', 'b1'],
      [],
      [
        link('a1', 'ibu'),
        link('a2', 'ibu'),
        link('b1', 'ibu', 'FOSTER'),
      ],
    )
    expect(g.siblingsOf('a1')).toEqual(['a2', 'b1'])
    expect(g.siblingsOf('a2')).toEqual(['a1', 'b1'])
  })

  it('case 3: one person has two PARTNERs (legal remarriage)', () => {
    const g = buildKinshipGraph(
      ['andi', 'beta', 'citra'],
      [makePartnerRelation('andi', 'beta'), makePartnerRelation('andi', 'citra')],
      [],
    )
    expect(g.partners.get('andi')).toEqual(['beta', 'citra'])
    expect(g.partners.get('beta')).toEqual(['andi'])
    expect(g.partners.get('citra')).toEqual(['andi'])
  })

  it('case 4: the same partner linked twice is not duplicated', () => {
    const g = buildKinshipGraph(
      ['x', 'y'],
      [makePartnerRelation('x', 'y'), makePartnerRelation('x', 'y')],
      [],
    )
    expect(g.partners.get('x')).toEqual(['y'])
    expect(g.partners.get('y')).toEqual(['x'])
  })

  it('case 5: a duplicate child link does not duplicate the result', () => {
    const g = buildKinshipGraph(
      ['c', 'p'],
      [],
      [link('c', 'p'), link('c', 'p', 'BIRTH')],
    )
    expect(g.parentsOf('c')).toEqual(['p'])
    expect(g.childrenOf('p')).toEqual(['c'])
  })

  it('case 6: a 3-level ancestor chain with maxDepth 2 bounded', () => {
    const g = buildKinshipGraph(
      ['c', 'p', 'gp', 'ggp'],
      [],
      [link('c', 'p'), link('p', 'gp'), link('gp', 'ggp')],
    )
    expect(g.ancestorsOf('c', 2).sort()).toEqual(['gp', 'p'])
    expect(g.ancestorsOf('c', 3).sort()).toEqual(['ggp', 'gp', 'p'])
    expect(g.ancestorsOf('c', 1)).toEqual(['p'])
  })

  it('case 7: 3-level descendants with a bounded maxDepth', () => {
    const g = buildKinshipGraph(
      ['root', 'a', 'b', 'x'],
      [],
      [link('a', 'root'), link('b', 'root'), link('x', 'a')],
    )
    expect(g.descendantsOf('root', 1).sort()).toEqual(['a', 'b'])
    expect(g.descendantsOf('root', 2).sort()).toEqual(['a', 'b', 'x'])
    expect(g.descendantsOf('a', 1)).toEqual(['x'])
  })

  it('case 8: ancestors and descendants do not loop without bound', () => {
    // guard: a cycle cannot occur in valid data, but the loop must stop at maxDepth
    const g = buildKinshipGraph(['m', 'n'], [], [link('m', 'n')])
    expect(g.ancestorsOf('m', 99)).toEqual(['n'])
    expect(g.descendantsOf('n', 99)).toEqual(['m'])
  })

  it('case 9: a person with no relations yields an empty array', () => {
    const g = buildKinshipGraph(['solo'], [], [])
    expect(g.parentsOf('solo')).toEqual([])
    expect(g.childrenOf('solo')).toEqual([])
    expect(g.siblingsOf('solo')).toEqual([])
    expect(g.ancestorsOf('solo', 3)).toEqual([])
    expect(g.descendantsOf('solo', 3)).toEqual([])
    expect(g.partners.get('solo')).toBeUndefined()
  })

  it('case 10: querying a person not in the set still yields an empty array', () => {
    const g = buildKinshipGraph(['a'], [], [])
    expect(g.parentsOf('hantu')).toEqual([])
    expect(g.siblingsOf('hantu')).toEqual([])
  })

  it('case 11: idempotent against childLinks input order', () => {
    const persons = ['c', 'p1', 'p2']
    const l1 = [link('c', 'p1'), link('c', 'p2')]
    const l2 = [link('c', 'p2'), link('c', 'p1')]
    const g1 = buildKinshipGraph(persons, [], l1)
    const g2 = buildKinshipGraph(persons, [], l2)
    expect(g1.parentsOf('c').sort()).toEqual(g2.parentsOf('c').sort())
    expect(g1.siblingsOf('c')).toEqual(g2.siblingsOf('c'))
  })

  it('case 12: idempotent against partnerLinks input order', () => {
    const g1 = buildKinshipGraph(
      ['a', 'b'],
      [makePartnerRelation('a', 'b')],
      [],
    )
    const g2 = buildKinshipGraph(
      ['a', 'b'],
      [makePartnerRelation('b', 'a')],
      [],
    )
    expect([...g1.partners.entries()].sort()).toEqual(
      [...g2.partners.entries()].sort(),
    )
  })

  it('case 13: self links and links to a person outside the set are ignored', () => {
    const g = buildKinshipGraph(
      ['a'],
      [],
      [link('a', 'a'), link('a', 'takada'), link('takada2', 'a')],
    )
    expect(g.parentsOf('a')).toEqual([])
    expect(g.childrenOf('a')).toEqual([])
  })

  it('case 14: re-exported types and helpers from the merged module stay live', async () => {
    const mod = await import('./kinship')
    expect(mod.EVENT_TYPES).toContain('BIRT')
    expect(mod.makeEvent('MARR').type).toBe('MARR')
    expect(mod.makePartnerRelation('a', 'b').type).toBe('PARTNER')
  })
})
