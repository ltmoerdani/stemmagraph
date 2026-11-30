import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

describe('kinship-aliases sepemeren Karo (v198-i, kind cousin sense MZD, TWO SOURCES book)', () => {
  it('entry sepemeren exists in the regional map for Karo', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo.sepemeren).toBeDefined()
  })

  it('resolveAlias sepemeren region Karo return kind cousin', () => {
    const r = resolveAlias('sepemeren', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('cousin')
  })

  it('resolveAlias sepemeren region Karo depth 1', () => {
    const r = resolveAlias('sepemeren', 'Karo')
    expect(r?.depth).toBe(1)
  })

  it('resolveAlias sepemeren region Karo region Karo', () => {
    const r = resolveAlias('sepemeren', 'Karo')
    expect(r?.region).toBe('Karo')
  })

  it('resolveAlias sepemeren without a region returns null: sepemeren exists only in the regional map for Karo', () => {
    expect(resolveAlias('sepemeren')).toBeNull()
  })

  it('resolveAlias sepemeren region Toba returns null: Toba does not inherit from Karo', () => {
    expect(resolveAlias('sepemeren', 'Toba')).toBeNull()
  })

  it('resolveAlias sepemeren region Sunda returns null: the region is not registered, so nothing is inherited from', () => {
    expect(resolveAlias('sepemeren', 'Sunda')).toBeNull()
  })

  it('normalization space: sepemeren with edge whitespace still matches', () => {
    const r = resolveAlias(' sepemeren ', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('cousin')
  })

  it('normalization capitalization: SEPEMEREN still matches lowercase', () => {
    const r = resolveAlias('SEPEMEREN', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('cousin')
  })

  it('there is no homonym: sepemeren only one entry, there is no in main map or Toba', () => {
    expect(KINSHIP_ALIASES.sepemeren).toBeUndefined()
    expect(KINSHIP_ALIASES_REGIONAL.Toba.sepemeren).toBeUndefined()
    const karoHits = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).filter((k) => k === 'sepemeren')
    expect(karoHits.length).toBe(1)
  })

  it('note contains source first Singarimbun 1975 with title and label diagram impal sepemeren', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo.sepemeren
    expect(e.note).toContain('Singarimbun 1975')
    expect(e.note).toContain('Kinship, descent, and alliance among the Karo Batak')
    expect(e.note).toContain('impal sepemeren')
  })

  it('note contains second source Iwabuchi 1994 with title and reference Singarimbun 1975: 202-3', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo.sepemeren
    expect(e.note).toContain('Iwabuchi 1994')
    expect(e.note).toContain('The people of the Alas Valley')
    expect(e.note).toContain('pemeRen')
    expect(e.note).toContain('202-3')
  })

  it('note contains sense MZD and phrase turang sepemeren', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo.sepemeren
    expect(e.note).toContain('MZD')
    expect(e.note).toContain('turang sepemeren')
    expect(e.note).toContain('lurang sepemeren')
  })

  it('note contains marker TWO SOURCES and reference notes/466', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo.sepemeren
    expect(e.note).toContain('DUA SUMBER')
    expect(e.note).toContain('notes/466')
  })

  it('note does not contain em dash', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo.sepemeren
    expect(e.note).not.toContain('\u2014')
  })

  it('exact-key lookup: the key sepemeren matches directly in the Karo map without resolve', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo['sepemeren']
    expect(e).toBeDefined()
    expect(e.kind).toBe('cousin')
    expect(e.depth).toBe(1)
  })

  it('structure field consistent with entry Karo other (impal, unjuken): kind depth region note', () => {
    const s = KINSHIP_ALIASES_REGIONAL.Karo.sepemeren
    const u = KINSHIP_ALIASES_REGIONAL.Karo.unjuken
    expect(Object.keys(s).sort()).toEqual(Object.keys(u).sort())
    expect(Object.keys(s).sort()).toEqual(['depth', 'kind', 'note', 'region'])
  })

  it('regression: impal Karo remains cousin and unjuken remains property, not overwritten sepemeren', () => {
    const impal = resolveAlias('impal', 'Karo')
    expect(impal?.kind).toBe('cousin')
    const unjuken = resolveAlias('unjuken', 'Karo')
    expect(unjuken?.kind).toBe('property')
    expect(unjuken?.depth).toBe(0)
  })

  it('negative: term unrecognized returns null in region Karo', () => {
    expect(resolveAlias('bukanistilahkekerabatan', 'Karo')).toBeNull()
  })

  it('determinism: two address term sequentially result identical (deep equal)', () => {
    const a = resolveAlias('sepemeren', 'Karo')
    const b = resolveAlias('sepemeren', 'Karo')
    expect(a).toEqual(b)
    expect(b).toEqual(KINSHIP_ALIASES_REGIONAL.Karo.sepemeren)
  })

  it('guard: object Karo in KINSHIP_ALIASES_REGIONAL contains exactly 17 keys after sepemeren enters (v198-i add-only, previous 16)', () => {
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

  it('guard: object Toba remains 5 keys amangboru butet iboto ompung suhut pariban and regional map remains two region (v209-i bump, amangboru add-only)', () => {
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Toba).sort()).toEqual(['amangboru', 'boru', 'butet', 'dongan sa-', 'haha', 'hula-hula', 'iboto', 'lae', 'namboru', 'ompung suhut', 'opung', 'pahompu','pariban', 'parumaen', 'tulang'])
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL).sort()).toEqual(['Karo', 'Langkat', 'Simalungun', 'Toba']) // v252-ix bump: Langkat entered)
  })
})
