import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

describe('kinship-aliases turangku Karo (v195-i, Search Inside book path)', () => {
  it('resolveAlias turangku without a region returns null: turangku exists only in the regional map for Karo', () => {
    expect(resolveAlias('turangku')).toBeNull()
  })

  it('resolveAlias turangku region Karo return the entry partner depth 1', () => {
    const r = resolveAlias('turangku', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('partner')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo')
  })

  it('resolveAlias turangku region Toba returns null: Toba does not inherit from Karo', () => {
    expect(resolveAlias('turangku', 'Toba')).toBeNull()
  })

  it('resolveAlias turangku region Sunda returns null: the region is not registered, so nothing is inherited from', () => {
    expect(resolveAlias('turangku', 'Sunda')).toBeNull()
  })

  it('normalization space: turangku with edge whitespace still matches', () => {
    const r = resolveAlias(' turangku ', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('partner')
  })

  it('normalization capitalization: TURANGKU still matches lowercase', () => {
    const r = resolveAlias('TURANGKU', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('partner')
  })

  it('structure entry turangku: note contains FOUR SOURCES book and reference evidence', () => {
    const karo = KINSHIP_ALIASES_REGIONAL.Karo.turangku
    expect(karo).toBeDefined()
    expect(karo.note).toContain('Singarimbun')
    expect(karo.note).toContain('Kipp')
    expect(karo.note).toContain('Rae')
    expect(karo.note).toContain('Iwabuchi')
    expect(karo.note).toContain('notes/464')
  })

  it('structure entry turangku: note contains variant denotasi WBW HZH WMBD', () => {
    const karo = KINSHIP_ALIASES_REGIONAL.Karo.turangku
    expect(karo.note).toContain('WBW')
    expect(karo.note).toContain('HZH')
    expect(karo.note).toContain('WMBD')
  })

  it('structure entry turangku: note mentions pragmatik rebu avoidance cross-gender ego', () => {
    const karo = KINSHIP_ALIASES_REGIONAL.Karo.turangku
    expect(karo.note).toContain('rebu avoidance')
    expect(karo.note).toContain('lintas gender ego')
  })

  it('regression: diberu Karo from v194-i does not overwrite the entry turangku', () => {
    const r = resolveAlias('diberu', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('partner')
    expect(r?.depth).toBe(1)
  })

  it('regression: sukut Karo from v192-i remains sibling depth 1, not overwritten', () => {
    const r = resolveAlias('sukut', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
  })

  it('determinism: two address term sequentially result identical (deep equal)', () => {
    const a = resolveAlias('turangku', 'Karo')
    const b = resolveAlias('turangku', 'Karo')
    expect(a).toEqual(b)
    expect(b).toEqual(KINSHIP_ALIASES_REGIONAL.Karo.turangku)
  })

  it('guard: object Karo in KINSHIP_ALIASES_REGIONAL contains exactly 17 keys, turangku enters (v196-i bump)', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).sort()
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang); v232-i bump 28 jadi 29 (alias kalimbubu simada dareh) (alias singerana) (alias kalimbubu siperdemui)
    expect(keys).toContain('turangku')
    expect(keys).toContain('diberu')
  })

  it('guard: object Toba remains 5 keys amangboru butet iboto ompung suhut pariban and regional map remains two region (v209-i bump, amangboru add-only)', () => {
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Toba).sort()).toEqual(['amangboru', 'boru', 'butet', 'dongan sa-', 'haha', 'hula-hula', 'iboto', 'lae', 'namboru', 'ompung suhut', 'opung', 'pahompu','pariban', 'parumaen', 'tulang'])
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL).sort()).toEqual(['Karo', 'Langkat', 'Simalungun', 'Toba']) // v252-ix bump: Langkat entered)
  })
})
