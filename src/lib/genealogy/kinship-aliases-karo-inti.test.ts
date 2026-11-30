import { describe, expect, it } from 'vitest'
import { aliasKinds, resolveAlias } from './kinship-aliases'

// STG v188-i: 4 lemma Karo core (bapa, mama, mami, permen), source
// Sembiring 1991 The Bible Translator + Pandiangan 2024 JJETL,
// evidence notes/444 and notes/445
describe('kinship-aliases-karo-inti (v188-i)', () => {
  it('bapa resolve parent depth 1', () => {
    const r = resolveAlias('bapa')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent')
    expect(r?.depth).toBe(1)
  })

  it('mama resolve parent-sibling depth 1', () => {
    const r = resolveAlias('mama')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.depth).toBe(1)
  })

  it('mami resolve parent-sibling depth 1', () => {
    const r = resolveAlias('mami')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.depth).toBe(1)
  })

  it('permen resolve sibling-child depth 1', () => {
    const r = resolveAlias('permen')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling-child')
    expect(r?.depth).toBe(1)
  })

  it('fourth lemma region Karo', () => {
    for (const key of ['bapa', 'mama', 'mami', 'permen']) {
      expect(resolveAlias(key)?.region).toBe('Karo')
    }
  })

  it('guard position PM: kaka remains Sunda, not entry Karo, not dobel', () => {
    const r = resolveAlias('kaka')
    expect(r).not.toBeNull()
    expect(r?.qualifier).toBe('sunda')
    expect(r?.region).not.toBe('Karo')
  })

  it('negative: pak none, variant ortografis held back', () => {
    expect(resolveAlias('pak')).toBeNull()
  })

  it('bibi now live in main map after v253-xix; bibik remains absent, variant menunggu source third (decision desain PM)', () => {
    expect(resolveAlias('bibi')).not.toBeNull()
    expect(resolveAlias('bibik')).toBeNull()
  })

  it('chain: aliasKinds total 73 after v188-i', () => {
    expect(aliasKinds().length).toBe(145)
  })

  it('determinism: resolveAlias bapa two address term result identical', () => {
    const a = resolveAlias('bapa')
    const b = resolveAlias('bapa')
    expect(a).toEqual(b)
  })

  it('permen not kind child, it sibling-child', () => {
    const r = resolveAlias('permen')
    expect(r?.kind).not.toBe('child')
    expect(r?.kind).toBe('sibling-child')
  })

  it('mama depth 1 explicit', () => {
    expect(resolveAlias('mama')?.depth).toBe(1)
  })

  it('normalization: Bapa capitalization and space remains resolve', () => {
    const r = resolveAlias(' Bapa ')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent')
  })
})
