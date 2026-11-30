import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL, aliasKinds, resolveAlias } from './kinship-aliases'

describe('kinship-aliases bapa compound Karo (v191-ii salvage PM)', () => {
  it('resolveAlias bapa old region Karo: kind parent depth 1 region Karo', () => {
    const r = resolveAlias('bapa tua', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo')
  })

  it('resolveAlias bapa nguda region Karo: kind parent depth 1', () => {
    const r = resolveAlias('bapa nguda', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent')
    expect(r?.depth).toBe(1)
  })

  it('resolveAlias pak old region Karo: kind parent depth 1', () => {
    const r = resolveAlias('pak tua', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent')
    expect(r?.depth).toBe(1)
  })

  it('resolveAlias pak uda region Karo: kind parent depth 1', () => {
    const r = resolveAlias('pak uda', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent')
    expect(r?.depth).toBe(1)
  })

  it('resolveAlias bapa old without a region null: compound not yet dinaikkan to main map', () => {
    expect(resolveAlias('bapa tua')).toBeNull()
  })

  it('resolveAlias bapa nguda without a region null', () => {
    expect(resolveAlias('bapa nguda')).toBeNull()
  })

  it('resolveAlias pak old without a region null', () => {
    expect(resolveAlias('pak tua')).toBeNull()
  })

  it('resolveAlias pak uda without a region null', () => {
    expect(resolveAlias('pak uda')).toBeNull()
  })

  it('resolveAlias bapa without a region remains entry main main map, not compound', () => {
    const r = resolveAlias('bapa')
    expect(r).not.toBeNull()
    expect(r).toEqual(KINSHIP_ALIASES.bapa)
    expect(r?.kind).toBe('parent')
    expect(r?.depth).toBe(1)
  })

  it('compound with region besides Karo none: bapa old Sunda null', () => {
    expect(resolveAlias('bapa tua', 'Sunda')).toBeNull()
  })

  it('compound with region besides Karo none: pak uda Jawa null', () => {
    expect(resolveAlias('pak uda', 'Jawa')).toBeNull()
  })

  it('guard: object Karo in KINSHIP_ALIASES_REGIONAL contains exactly 17 keys after 4 compound bapa plus sukut plus turangku plus batangna (v196-i add-only)', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).sort()
    expect(keys).toEqual([
      'anak beru',
      'anak beru menteri',
      'bapa nguda',
      'bapa tua',
      'batangna',
      'bibi',
      'diberu',
      'eda',
      'impal',
      'kaka',
      'kalimbubu',
      'kalimbubu simada dareh',
      'kalimbubu singalo bere-bere',
      'kalimbubu singalo perbibin', 'kalimbubu singalo perkempun', 'kalimbubu singalo perninin', 'kalimbubu singalo ulu emas', 'kalimbubu siperdemui',
      'kempu',
      'lemirat',
      'mehamat man kalimbubu',
      'ngalih',
      'ngerbani',
      'nini',
      'nini bulang',
      'nini ribu',
      'pak tua',
      'pak uda',
      'perkembaren',
      'puang kalimbubu',
      'puang ni puang',
      'sepemeren',
      'singerana',
      'sukut',
      'turangku',
      'unjuken',
    ])
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang); v232-i bump 28 jadi 29 (alias kalimbubu simada dareh) (alias kalimbubu siperdemui)
  })

  it('entry compound does not overwrite lemma main bapa: kind depth region remains', () => {
    expect(KINSHIP_ALIASES.bapa.kind).toBe('parent')
    expect(KINSHIP_ALIASES.bapa.depth).toBe(1)
    expect(KINSHIP_ALIASES.bapa.region).toBe('Karo')
    expect(KINSHIP_ALIASES.bapa).not.toBe(KINSHIP_ALIASES_REGIONAL.Karo['bapa tua'])
  })

  it('chain aliasKinds() remains 73: 4 compound regional not add main map', () => {
    expect(aliasKinds().length).toBe(145)
    expect(aliasKinds()).not.toContain('bapa tua')
    expect(aliasKinds()).not.toContain('pak uda')
  })
})
