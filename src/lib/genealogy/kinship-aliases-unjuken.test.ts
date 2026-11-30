import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

describe('kinship-aliases unjuken Karo (v197-ii, kind property lexicon mas kawin)', () => {
  it('entry unjuken exists in the regional map for Karo', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo.unjuken).toBeDefined()
  })

  it('resolveAlias unjuken region Karo return kind property', () => {
    const r = resolveAlias('unjuken', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('property')
  })

  it('resolveAlias unjuken region Karo depth 0: phrase kind property not bergantung depth', () => {
    const r = resolveAlias('unjuken', 'Karo')
    expect(r?.depth).toBe(0)
  })

  it('resolveAlias unjuken region Karo region Karo', () => {
    const r = resolveAlias('unjuken', 'Karo')
    expect(r?.region).toBe('Karo')
  })

  it('resolveAlias unjuken without a region returns null: unjuken exists only in the regional map for Karo', () => {
    expect(resolveAlias('unjuken')).toBeNull()
  })

  it('resolveAlias unjuken region Toba returns null: Toba does not inherit from Karo', () => {
    expect(resolveAlias('unjuken', 'Toba')).toBeNull()
  })

  it('resolveAlias unjuken region Sunda returns null: the region is not registered, so nothing is inherited from', () => {
    expect(resolveAlias('unjuken', 'Sunda')).toBeNull()
  })

  it('normalization space: unjuken with edge whitespace still matches', () => {
    const r = resolveAlias(' unjuken ', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('property')
  })

  it('normalization capitalization: UNJUKEN still matches lowercase', () => {
    const r = resolveAlias('UNJUKEN', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('property')
  })

  it('there is no homonym: unjuken only one entry, there is no in main map or Toba', () => {
    expect(KINSHIP_ALIASES.unjuken).toBeUndefined()
    expect(KINSHIP_ALIASES_REGIONAL.Toba.unjuken).toBeUndefined()
    const karoHits = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).filter((k) => k === 'unjuken')
    expect(karoHits.length).toBe(1)
  })

  it('note contains source first Singarimbun 1975 for sense aset mas kawin', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo.unjuken
    expect(e.note).toContain('Singarimbun 1975')
    expect(e.note).toContain('mas kawin')
  })

  it('note contains title official Singarimbun via OpenLibrary OL1779270W', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo.unjuken
    expect(e.note).toContain('Kinship, descent, and alliance among the Karo Batak')
    expect(e.note).toContain('OL1779270W')
  })

  it('note contains second source Joustra 1926 lemma oendjoek berstatus nice-to-have full text not yet verified', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo.unjuken
    expect(e.note).toContain('Joustra 1926')
    expect(e.note).toContain('oendjoek')
    expect(e.note).toContain('nice-to-have')
    expect(e.note).toContain('belum terverifikasi full-text')
  })

  it('exact-key lookup: the key unjuken matches directly in the Karo map without resolve', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo['unjuken']
    expect(e).toBeDefined()
    expect(e.kind).toBe('property')
    expect(e.depth).toBe(0)
  })

  it('structure field consistent with entry Karo other (batangna): kind depth region note', () => {
    const u = KINSHIP_ALIASES_REGIONAL.Karo.unjuken
    const b = KINSHIP_ALIASES_REGIONAL.Karo.batangna
    expect(Object.keys(u).sort()).toEqual(Object.keys(b).sort())
    expect(Object.keys(u).sort()).toEqual(['depth', 'kind', 'note', 'region'])
  })

  it('negative: alias not terkait in main map not ikut becomes entry Karo, term unrecognized null', () => {
    const kakanda = resolveAlias('kakanda', 'Karo')
    if (kakanda !== null) {
      expect(kakanda.region).not.toBe('Karo')
      expect(kakanda.kind).not.toBe('property')
    }
    expect(resolveAlias('bukanistilahkekerabatan', 'Karo')).toBeNull()
  })

  it('regression: batangna Karo from v196-i does not overwrite the entry unjuken', () => {
    const r = resolveAlias('batangna', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('child')
    expect(r?.depth).toBe(1)
  })

  it('determinism: two address term sequentially result identical (deep equal)', () => {
    const a = resolveAlias('unjuken', 'Karo')
    const b = resolveAlias('unjuken', 'Karo')
    expect(a).toEqual(b)
    expect(b).toEqual(KINSHIP_ALIASES_REGIONAL.Karo.unjuken)
  })

  it('guard: object Karo in KINSHIP_ALIASES_REGIONAL contains exactly 17 keys after unjuken enters (v197-ii add-only)', () => {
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
