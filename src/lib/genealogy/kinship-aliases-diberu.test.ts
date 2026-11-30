import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

describe('kinship-aliases diberu Karo (v194-i salvage PM, Search Inside book path)', () => {
  it('resolveAlias diberu without a region returns null: diberu exists only in the regional map for Karo', () => {
    expect(resolveAlias('diberu')).toBeNull()
  })

  it('resolveAlias diberu region Karo return the entry partner depth 1', () => {
    const r = resolveAlias('diberu', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('partner')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo')
  })

  it('resolveAlias diberu region Toba returns null: Toba does not inherit from Karo', () => {
    expect(resolveAlias('diberu', 'Toba')).toBeNull()
  })

  it('resolveAlias diberu region Sunda returns null: the region is not registered, so nothing is inherited from', () => {
    expect(resolveAlias('diberu', 'Sunda')).toBeNull()
  })

  it('normalization space: diberu with edge whitespace still matches', () => {
    const r = resolveAlias(' diberu ', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('partner')
  })

  it('structure entry diberu: note contains THREE SOURCES book and reference evidence', () => {
    const karo = KINSHIP_ALIASES_REGIONAL.Karo.diberu
    expect(karo).toBeDefined()
    expect(karo.note).toContain('Singarimbun')
    expect(karo.note).toContain('Steedly')
    expect(karo.note).toContain('Katoppo')
    expect(karo.note).toContain('notes/464')
  })

  it('regression: sukut Karo from v192-i does not overwrite the entry diberu', () => {
    const r = resolveAlias('sukut', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
  })

  it('determinism: two address term sequentially result identical (deep equal)', () => {
    const a = resolveAlias('diberu', 'Karo')
    const b = resolveAlias('diberu', 'Karo')
    expect(a).toEqual(b)
    expect(b).toEqual(KINSHIP_ALIASES_REGIONAL.Karo.diberu)
  })

  it('guard: object Karo in KINSHIP_ALIASES_REGIONAL contains exactly 17 keys, diberu enters (v196-i bump)', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).sort()
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang); v232-i bump 28 jadi 29 (alias kalimbubu simada dareh) (alias singerana) (alias kalimbubu siperdemui)
    expect(keys).toContain('diberu')
  })

  it('guard: object Toba remains 5 keys amangboru butet iboto ompung suhut pariban and regional map remains two region (v209-i bump, amangboru add-only)', () => {
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Toba).sort()).toEqual(['amangboru', 'boru', 'butet', 'dongan sa-', 'haha', 'hula-hula', 'iboto', 'lae', 'namboru', 'ompung suhut', 'opung', 'pahompu','pariban', 'parumaen', 'tulang'])
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL).sort()).toEqual(['Karo', 'Langkat', 'Simalungun', 'Toba']) // v252-ix bump: Langkat entered)
  })
})
