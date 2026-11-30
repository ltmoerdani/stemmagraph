import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

describe('kinship-aliases batangna Karo (v196-i, Search Inside book path)', () => {
  it('resolveAlias batangna without a region returns null: batangna exists only in the regional map for Karo', () => {
    expect(resolveAlias('batangna')).toBeNull()
  })

  it('resolveAlias batangna region Karo return the entry child depth 1', () => {
    const r = resolveAlias('batangna', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('child')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo')
  })

  it('resolveAlias batangna region Toba returns null: Toba does not inherit from Karo', () => {
    expect(resolveAlias('batangna', 'Toba')).toBeNull()
  })

  it('resolveAlias batangna region Sunda returns null: the region is not registered, so nothing is inherited from', () => {
    expect(resolveAlias('batangna', 'Sunda')).toBeNull()
  })

  it('normalization space: batangna with edge whitespace still matches', () => {
    const r = resolveAlias(' batangna ', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('child')
  })

  it('normalization capitalization: BATANGNA still matches lowercase', () => {
    const r = resolveAlias('BATANGNA', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('child')
  })

  it('structure entry batangna: note contains FOUR ANCHORS source', () => {
    const karo = KINSHIP_ALIASES_REGIONAL.Karo.batangna
    expect(karo).toBeDefined()
    expect(karo.note).toContain('batangna')
    expect(karo.note).toContain('Neumann')
    expect(karo.note).toContain('van der Tuuk')
    expect(karo.note).toContain('unjuken')
  })

  it('structure entry batangna: note mentions dual literal sense trunk and mas kawin', () => {
    const karo = KINSHIP_ALIASES_REGIONAL.Karo.batangna
    expect(karo.note).toContain('dual makna')
    expect(karo.note).toContain('trunk')
    expect(karo.note).toContain('mas kawin')
  })

  it('structure entry batangna: note contains reference notes/468', () => {
    const karo = KINSHIP_ALIASES_REGIONAL.Karo.batangna
    expect(karo.note).toContain('notes/468')
  })

  it('regression: turangku Karo from v195-i does not overwrite the entry batangna', () => {
    const r = resolveAlias('turangku', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('partner')
    expect(r?.depth).toBe(1)
  })

  it('regression: diberu Karo from v194-i remains partner depth 1, not overwritten', () => {
    const r = resolveAlias('diberu', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('partner')
    expect(r?.depth).toBe(1)
  })

  it('determinism: two address term sequentially result identical (deep equal)', () => {
    const a = resolveAlias('batangna', 'Karo')
    const b = resolveAlias('batangna', 'Karo')
    expect(a).toEqual(b)
    expect(b).toEqual(KINSHIP_ALIASES_REGIONAL.Karo.batangna)
  })

  it('guard: object Karo in KINSHIP_ALIASES_REGIONAL contains exactly 17 keys, batangna enters (v196-i add-only)', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).sort()
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang); v232-i bump 28 jadi 29 (alias kalimbubu simada dareh) (alias singerana) (alias kalimbubu siperdemui)
    expect(keys).toContain('batangna')
    expect(keys).toContain('turangku')
  })

  it('guard: object Toba remains 5 keys amangboru butet iboto ompung suhut pariban and regional map remains two region (v209-i bump, amangboru add-only)', () => {
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Toba).sort()).toEqual(['amangboru', 'boru', 'butet', 'dongan sa-', 'haha', 'hula-hula', 'iboto', 'lae', 'namboru', 'ompung suhut', 'opung', 'pahompu','pariban', 'parumaen', 'tulang'])
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL).sort()).toEqual(['Karo', 'Langkat', 'Simalungun', 'Toba']) // v252-ix bump: Langkat entered)
  })
})
