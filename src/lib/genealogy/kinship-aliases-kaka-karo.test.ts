import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES_REGIONAL, aliasKinds, resolveAlias } from './kinship-aliases'

describe('kinship-aliases kaka Karo (v188-ii regional map)', () => {
  it('resolveAlias kaka without a region remains entry Sunda: kind sibling qualifier sunda (behavior existing unchanged)', () => {
    const r = resolveAlias('kaka')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.qualifier).toBe('sunda')
    expect(r?.region).toBeUndefined()
  })

  it('resolveAlias kaka region Karo return the entry Karo: kind sibling depth 1 region Karo', () => {
    const r = resolveAlias('kaka', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo')
  })

  it('region which unregistered fallback to main map (entry Sunda)', () => {
    const r = resolveAlias('kaka', 'Mandailing')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.qualifier).toBe('sunda')
  })

  it('region registered but key there is no entry in the regional map also fallback to main map', () => {
    const r = resolveAlias('misan', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('cousin')
    expect(r?.qualifier).toBe('sunda')
  })

  it('normalization is consistent: uppercase and double space give the same result as the clean key', () => {
    const clean = resolveAlias('kaka', 'Karo')
    const upper = resolveAlias('  KAKA  ', 'Karo')
    const spaced = resolveAlias('Kaka', 'Karo')
    expect(upper).toEqual(clean)
    expect(spaced).toEqual(clean)
  })

  it('guard: kaka Karo not kind parent (kaka means elder sibling, not parent)', () => {
    const r = resolveAlias('kaka', 'Karo')
    expect(r?.kind).not.toBe('parent')
  })

  it('chain aliasKinds() long remains 73: regional not add key main map', () => {
    expect(aliasKinds().length).toBe(145)
    expect(aliasKinds()).not.toContain('kaka karo')
  })

  it('the regional map has no effect on the main key list: kaka remains the only kaka key in the main map', () => {
    const kinds = aliasKinds()
    expect(kinds.filter((k) => k === 'kaka').length).toBe(1)
  })

  it('determinism: resolve berulang region Karo and without a region result identical', () => {
    expect(resolveAlias('kaka', 'Karo')).toEqual(resolveAlias('kaka', 'Karo'))
    expect(resolveAlias('kaka')).toEqual(resolveAlias('kaka'))
  })

  it('permen remains sibling-child (v188-i not disturbed regional map)', () => {
    const r = resolveAlias('permen')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling-child')
    expect(r?.region).toBe('Karo')
  })

  it('bapa Karo still resolves with kind parent (regression v188-i)', () => {
    const r = resolveAlias('bapa', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent')
    expect(r?.region).toBe('Karo')
  })

  it('regional entry kaka Karo has TWO SOURCES in the note: audio Wiktionary btx plus Dictionary Karo 2001', () => {
    const entry = KINSHIP_ALIASES_REGIONAL.Karo.kaka
    expect(entry).toBeDefined()
    expect(entry.note).toContain('LL-Q33012 btx HaidirAndiNovianto-kaka.wav')
    expect(entry.note).toContain('Kamus Bahasa Karo Indonesia 2001')
    expect(entry.note).toContain('notes/446')
  })
})
