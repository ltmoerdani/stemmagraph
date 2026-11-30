import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

describe('kinship-aliases sukut Karo (v192-i regional map, kutub third rakut sitelu)', () => {
  it('resolveAlias sukut without a region returns null: sukut exists only in the regional map for Karo', () => {
    expect(resolveAlias('sukut')).toBeNull()
  })

  it('resolveAlias sukut region Karo return the entry sibling depth 1', () => {
    const r = resolveAlias('sukut', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo')
  })

  it('resolveAlias sukut region Sunda returns null: Sunda is not registered as the owner of sukut', () => {
    expect(resolveAlias('sukut', 'Sunda')).toBeNull()
  })

  it('normalize space: sukut with edge whitespace still matches', () => {
    const r = resolveAlias(' sukut ', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
  })

  it('structure entry sukut: note contains two DOI jurnal and evidence notes/459', () => {
    const karo = KINSHIP_ALIASES_REGIONAL.Karo
    expect(karo.sukut).toBeDefined()
    expect(karo.sukut.region).toBe('Karo')
    expect(karo.sukut.note).toContain('10.14421/jsa.2017.112-06')
    expect(karo.sukut.note).toContain('10.33153/dewaruci.v12i1.2515')
    expect(karo.sukut.note).toContain('notes/459')
  })

  it('determinism: two address term sequentially result identical (deep equal)', () => {
    const a = resolveAlias('sukut', 'Karo')
    const b = resolveAlias('sukut', 'Karo')
    expect(a).toEqual(b)
    expect(b).toEqual(KINSHIP_ALIASES_REGIONAL.Karo.sukut)
  })

  it('regression: resolveAlias senina remains regional entry sibling that already exists', () => {
    const r = resolveAlias('senina', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
  })

  it('regression: resolveAlias sembuyak remains regional entry sibling that already exists', () => {
    const r = resolveAlias('sembuyak', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
  })

  it('regression: resolveAlias nini without a region remains global entry grandparent multi region', () => {
    const r = resolveAlias('nini')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.region).toContain('Karo')
  })

  it('regression: compound bapa old from v191-ii does not overwrite the entry sukut', () => {
    const r = resolveAlias('bapa tua', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent')
  })

  it('determinism full: result equal to object regional map exact', () => {
    expect(resolveAlias('sukut', 'Karo')).toEqual(KINSHIP_ALIASES_REGIONAL.Karo.sukut)
  })

  it('guard: object Karo in KINSHIP_ALIASES_REGIONAL contains exactly 17 keys (v196-i bump, sukut remains)', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).sort()
    expect(keys).toEqual(['anak beru', 'anak beru menteri', 'bapa nguda', 'bapa tua', 'batangna', 'bibi', 'diberu', 'eda', 'impal', 'kaka', 'kalimbubu', 'kalimbubu simada dareh', 'kalimbubu singalo bere-bere', 'kalimbubu singalo perbibin', 'kalimbubu singalo perkempun', 'kalimbubu singalo perninin', 'kalimbubu singalo ulu emas', 'kalimbubu siperdemui', 'kempu', 'lemirat', 'mehamat man kalimbubu', 'ngalih', 'ngerbani', 'nini', 'nini bulang', 'nini ribu', 'pak tua', 'pak uda', 'perkembaren', 'puang kalimbubu', 'puang ni puang', 'sepemeren', 'singerana', 'sukut', 'turangku', 'unjuken'])
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang); v232-i bump 28 jadi 29 (alias kalimbubu simada dareh) (alias singerana) (alias kalimbubu siperdemui)
  })
})
