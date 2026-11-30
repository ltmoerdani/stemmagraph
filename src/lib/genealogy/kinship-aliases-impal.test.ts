import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

describe('kinship-aliases impal Karo (v189-i regional map)', () => {
  it('resolveAlias impal without a region returns null: impal exists only in the regional map for Karo', () => {
    expect(resolveAlias('impal')).toBeNull()
  })

  it('resolveAlias Impal region Karo return the entry cousin without depth', () => {
    const r = resolveAlias('Impal ', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('cousin')
    expect(r?.depth).toBeUndefined()
  })

  it('resolveAlias impal region Sunda returns null: Sunda is not registered as the owner of impal', () => {
    expect(resolveAlias('impal', 'Sunda')).toBeNull()
  })

  it('normalize space: impal with edge whitespace still matches', () => {
    const r = resolveAlias(' impal ', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('cousin')
  })

  it('normalize middle dot: impal· still matches via normalize, an ordinary dot is not stripped by normalize', () => {
    const r = resolveAlias('impal·', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('cousin')
    expect(resolveAlias('impal.', 'Karo')).toBeNull()
  })

  it('regression: entry kaka Karo remains present with kind sibling depth 1', () => {
    const karo = KINSHIP_ALIASES_REGIONAL.Karo
    expect(karo.kaka).toBeDefined()
    expect(karo.kaka.kind).toBe('sibling')
    expect(karo.kaka.depth).toBe(1)
  })

  it('resolveAlias kaka region Karo remains regional sibling, not global entry Sunda', () => {
    const r = resolveAlias('kaka', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.region).toBe('Karo')
  })

  it('regression: resolveAlias kaka without a region remains global entry Sunda that already exists', () => {
    const r = resolveAlias('kaka')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.qualifier).toBe('sunda')
    expect(r?.region).toBeUndefined()
  })

  it('structure entry impal: region Karo and note contains source Sembiring', () => {
    const karo = KINSHIP_ALIASES_REGIONAL.Karo
    expect(karo.impal).toBeDefined()
    expect(karo.impal.region).toBe('Karo')
    expect(karo.impal.note).toContain('Sembiring')
  })

  it('determinism: two address term sequentially result identical (deep equal)', () => {
    const a = resolveAlias('impal', 'Karo')
    const b = resolveAlias('impal', 'Karo')
    expect(a).toEqual(b)
    expect(b).toEqual(KINSHIP_ALIASES_REGIONAL.Karo.impal)
  })

  it('regression: resolveAlias nini remains global entry grandparent multi region', () => {
    const r = resolveAlias('nini')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.region).toContain('Karo')
  })

  it('guard: object Karo in KINSHIP_ALIASES_REGIONAL contains exactly 17 keys, kaka impal kempu bibi nini nini ribu nini bulang plus 4 compound bapa plus sukut plus turangku plus batangna (v196-i bump)', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).sort()
    expect(keys).toEqual(['anak beru', 'anak beru menteri', 'bapa nguda', 'bapa tua', 'batangna', 'bibi', 'diberu', 'eda', 'impal', 'kaka', 'kalimbubu', 'kalimbubu simada dareh', 'kalimbubu singalo bere-bere', 'kalimbubu singalo perbibin', 'kalimbubu singalo perkempun', 'kalimbubu singalo perninin', 'kalimbubu singalo ulu emas', 'kalimbubu siperdemui', 'kempu', 'lemirat', 'mehamat man kalimbubu', 'ngalih', 'ngerbani', 'nini', 'nini bulang', 'nini ribu', 'pak tua', 'pak uda', 'perkembaren', 'puang kalimbubu', 'puang ni puang', 'sepemeren', 'singerana', 'sukut', 'turangku', 'unjuken'])
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang); v232-i bump 28 jadi 29 (alias kalimbubu simada dareh) (alias singerana) (alias kalimbubu siperdemui)
  })
})
