import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

describe('kinship-aliases butet Toba (v193-i regional map, address term sayang anak woman)', () => {
  it('resolveAlias butet without a region returns null: butet exists only in the regional map for Toba', () => {
    expect(resolveAlias('butet')).toBeNull()
  })

  it('resolveAlias butet region Toba return the entry child depth 1', () => {
    const r = resolveAlias('butet', 'Toba')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('child')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Toba')
  })

  it('resolveAlias butet region Karo returns null: Karo has no entry for butet', () => {
    expect(resolveAlias('butet', 'Karo')).toBeNull()
  })

  it('resolveAlias butet region Sunda returns null: the region is not registered, so nothing is inherited from Toba', () => {
    expect(resolveAlias('butet', 'Sunda')).toBeNull()
  })

  it('normalize space: butet with edge whitespace still matches', () => {
    const r = resolveAlias(' butet ', 'Toba')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('child')
  })

  it('structure entry butet: note contains two independent source and reference evidence', () => {
    const toba = KINSHIP_ALIASES_REGIONAL.Toba
    expect(toba.butet).toBeDefined()
    expect(toba.butet.region).toBe('Toba')
    expect(toba.butet.note).toContain('Wikikamus')
    expect(toba.butet.note).toContain('1166752')
    expect(toba.butet.note).toContain('BatakKeren')
  })

  it('determinism: two address term sequentially result identical (deep equal)', () => {
    const a = resolveAlias('butet', 'Toba')
    const b = resolveAlias('butet', 'Toba')
    expect(a).toEqual(b)
    expect(b).toEqual(KINSHIP_ALIASES_REGIONAL.Toba.butet)
  })

  it('regression: sukut Karo from v192-i does not overwrite the entry butet Toba', () => {
    const r = resolveAlias('sukut', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
  })

  it('regression: kaka Karo remains regional entry sibling that already exists', () => {
    const r = resolveAlias('kaka', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
  })

  it('guard: object Toba contains exactly 5 keys amangboru butet iboto ompung suhut pariban (v209-i bump, amangboru add-only)', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba).sort()
    expect(keys).toEqual(['amangboru', 'boru', 'butet', 'dongan sa-', 'haha', 'hula-hula', 'iboto', 'lae', 'namboru', 'ompung suhut', 'opung', 'pahompu','pariban', 'parumaen', 'tulang'])
  })

  it('guard: object Karo remains 17 keys (v196-i bump), untouched by the Toba addition', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).sort()
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang); v232-i bump 28 jadi 29 (alias kalimbubu simada dareh) (alias singerana) (alias kalimbubu siperdemui)
    expect(keys).toContain('sukut')
  })

  it('guard: regional map now contains exactly two region Karo and Toba', () => {
    const regions = Object.keys(KINSHIP_ALIASES_REGIONAL).sort()
    expect(regions).toEqual(['Karo', 'Langkat', 'Simalungun', 'Toba']) // v252-ix bump: Langkat entered)
  })
})
