import { describe, it, expect } from 'vitest'
import { KINSHIP_ALIASES, resolveAlias, aliasKinds } from './kinship-aliases'

describe('KINSHIP_ALIASES', () => {
  it('anak resolve child', () => {
    expect(resolveAlias('anak')).toEqual({ kind: 'child' })
  })

  it('cucu resolve grandchild', () => {
    expect(resolveAlias('cucu')).toEqual({ kind: 'grandchild' })
  })

  it('cicit resolve descendant depth 3, note gel27 rev 2 dual-source', () => {
    const r = resolveAlias('cicit')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('descendant')
    expect(r?.depth).toBe(3)
    expect(r?.note).toContain('anak dari cucu')
  })

  it('piut resolve descendant depth 4', () => {
    expect(resolveAlias('piut')).toEqual({ kind: 'descendant', depth: 4 })
  })

  it('kakek resolve grandparent', () => {
    expect(resolveAlias('kakek')).toEqual({ kind: 'grandparent' })
  })

  it('phrase sub-entry nenek moyang resolve ancestor', () => {
    expect(resolveAlias('nenek moyang')).toEqual({ kind: 'ancestor' })
  })

  it('sepupu resolve cousin', () => {
    expect(resolveAlias('sepupu')).toEqual({ kind: 'cousin' })
  })

  it('keponakan resolve sibling-child', () => {
    expect(resolveAlias('keponakan')).toEqual({ kind: 'sibling-child' })
  })

  it('normalization middle dot mo·which equal to moyang', () => {
    expect(resolveAlias('mo·yang')).toEqual(resolveAlias('moyang'))
    expect(resolveAlias('mo·yang')).toEqual({
      kind: 'ancestor',
      note: 'homonim pangkat: jarak 2 berarti grandparent',
    })
  })

  it('normalization middle dot po·which equal to poyang', () => {
    expect(resolveAlias('po·yang')).toEqual(resolveAlias('poyang'))
    expect(resolveAlias('po·yang')).toEqual({
      kind: 'ancestor',
      depth: 4,
      note: 'makna 2 Mk: orang tua kakek atau nenek',
    })
  })

  it('qualifier opa cak tersimpan', () => {
    expect(resolveAlias('opa')).toEqual({ kind: 'grandparent', qualifier: 'cak', region: 'Betawi' })
  })

  it('qualifier eyang jw tersimpan', () => {
    expect(resolveAlias('eyang')).toEqual({
      kind: 'grandparent',
      qualifier: 'jw',
      region: 'Jawa',
      register: 'hormat',
    })
  })

  it('qualifier misan sunda tersimpan beserta note', () => {
    expect(resolveAlias('misan')).toEqual({
      kind: 'cousin',
      qualifier: 'sunda',
      note: 'makna 2 Jawa: turun satu pangkat',
    })
  })

  it('buyut membawa note direction two terjaga plus pengayaan gel27 rev 2', () => {
    const r = resolveAlias('buyut')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('descendant')
    expect(r?.depth).toBe(3)
    expect(r?.note).toContain('dua arah')
    expect(r?.note).toContain('kbbi.web.id/buyut')
  })

  it.each([
    'piat',
    'senenek',
    'semoyang',
    'miut',
    'ranggas',
    'cicit2',
    '',
  ])('kasus negatif %j resolve null', (phrase) => {
    expect(resolveAlias(phrase)).toBeNull()
  })

  it('aliasKinds terurut alphabetical and deterministik', () => {
    const kinds = aliasKinds()
    expect(kinds).toEqual([...kinds].sort())
    expect(kinds).toEqual(Object.keys(KINSHIP_ALIASES).sort())
    for (let i = 1; i < kinds.length; i++) {
      expect(kinds[i - 1] < kinds[i]).toBe(true)
    }
  })
})
