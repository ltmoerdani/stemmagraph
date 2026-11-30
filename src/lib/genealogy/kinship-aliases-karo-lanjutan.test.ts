import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES_REGIONAL, aliasKinds, resolveAlias } from './kinship-aliases'

describe('kinship-aliases Karo continuation (v189-ii kempu bibi)', () => {
  it('resolveAlias kempu region Karo return the entry Karo: kind grandchild depth 1 region Karo', () => {
    const r = resolveAlias('kempu', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandchild')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo')
  })

  it('resolveAlias kempu without a region null: must not leaks into main map', () => {
    const r = resolveAlias('kempu')
    expect(r).toBeNull()
  })

  it('resolveAlias bibi region Karo return the entry Karo: kind parent-sibling depth 1 region Karo', () => {
    const r = resolveAlias('bibi', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo')
  })

  it('resolveAlias bibi without a region now regarding global entry after v253-xix, entry Karo remains different namespace', () => {
    const r = resolveAlias('bibi')
    expect(r).not.toBeNull()
    expect(r?.region).toBeUndefined()
  })

  it('resolveAlias bere without a region null: held back decision PM, not yet added', () => {
    const r = resolveAlias('bere')
    expect(r).toBeNull()
  })

  it('resolveAlias bere region Karo remains null: held back decision PM, there is no entry in the regional map for Karo', () => {
    const r = resolveAlias('bere', 'Karo')
    expect(r).toBeNull()
  })

  it('regression: kaka Karo still resolves with kind sibling depth 1 region Karo', () => {
    const r = resolveAlias('kaka', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo')
  })

  it('regression: impal Karo still resolves with kind cousin region Karo', () => {
    const r = resolveAlias('impal', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('cousin')
    expect(r?.region).toBe('Karo')
  })

  it('count key part Karo in KINSHIP_ALIASES_REGIONAL remains 16: kaka impal kempu bibi nini nini ribu nini bulang plus 4 compound bapa plus sukut plus turangku plus batangna (v196-i)', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).sort()
    expect(keys).toEqual(['anak beru', 'anak beru menteri', 'bapa nguda', 'bapa tua', 'batangna', 'bibi', 'diberu', 'eda', 'impal', 'kaka', 'kalimbubu', 'kalimbubu simada dareh', 'kalimbubu singalo bere-bere', 'kalimbubu singalo perbibin', 'kalimbubu singalo perkempun', 'kalimbubu singalo perninin', 'kalimbubu singalo ulu emas', 'kalimbubu siperdemui', 'kempu', 'lemirat', 'mehamat man kalimbubu', 'ngalih', 'ngerbani', 'nini', 'nini bulang', 'nini ribu', 'pak tua', 'pak uda', 'perkembaren', 'puang kalimbubu', 'puang ni puang', 'sepemeren', 'singerana', 'sukut', 'turangku', 'unjuken'])
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang); v232-i bump 28 jadi 29 (alias kalimbubu simada dareh) (alias singerana) (alias kalimbubu siperdemui)
  })

  it('chain aliasKinds() total after v253-xix: entry kempu bibi Karo regional remains not add main map, bibi global live as separate key', () => {
    expect(aliasKinds().length).toBe(145)
    expect(aliasKinds()).not.toContain('kempu')
    expect(aliasKinds()).toContain('bibi')
  })

  it('normalization is consistent for kempu: uppercase and double space give the same result as the clean key', () => {
    const clean = resolveAlias('kempu', 'Karo')
    const upper = resolveAlias('  KEMPU  ', 'Karo')
    const spaced = resolveAlias('Kempu', 'Karo')
    expect(upper).toEqual(clean)
    expect(spaced).toEqual(clean)
  })

  it('guard U87 notes/448: bibi Karo not homograph KBVI Bt (mangga padi), entry this murni kinship sibling mother or father', () => {
    const entry = KINSHIP_ALIASES_REGIONAL.Karo.bibi
    expect(entry).toBeDefined()
    expect(entry.kind).toBe('parent-sibling')
    expect(entry.note).toContain('namespace terpisah dari homograf Indonesia')
    expect(entry.note).toContain('notes/448')
  })

  it('entry kempu Karo has THREE SOURCES in the note: dictionary 2001, Wiktionary btx, Sembiring 1991', () => {
    const entry = KINSHIP_ALIASES_REGIONAL.Karo.kempu
    expect(entry).toBeDefined()
    expect(entry.note).toContain('Kamus Bahasa Karo Indonesia 2001')
    expect(entry.note).toContain('Wiktionary ID')
    expect(entry.note).toContain('Sembiring 1991')
    expect(entry.note).toContain('notes/448')
  })

  it('determinism: resolve berulang kempu and bibi Karo result identical', () => {
    expect(resolveAlias('kempu', 'Karo')).toEqual(resolveAlias('kempu', 'Karo'))
    expect(resolveAlias('bibi', 'Karo')).toEqual(resolveAlias('bibi', 'Karo'))
  })
})
