import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'
import { expectNoteContains, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases eda Karo (v199-i, kind sibling, dual sense affine, THREE SOURCES across era)', () => {
  it('resolveAlias eda region Karo return kind sibling', () => {
    const r = resolveAlias('eda', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
  })

  it('resolveAlias eda region Karo depth 1', () => {
    expect(resolveAlias('eda', 'Karo')?.depth).toBe(1)
  })

  it('resolveAlias eda region Karo region Karo', () => {
    expect(resolveAlias('eda', 'Karo')?.region).toBe('Karo')
  })

  it('resolveAlias EDA uppercase equal to eda (normalization lowercase)', () => {
    expect(resolveAlias('EDA', 'Karo')).toEqual(resolveAlias('eda', 'Karo'))
    expect(resolveAlias('EDA', 'Karo')).not.toBeNull()
  })

  it('resolveAlias with whitespace at the ends: actual resolver perform trim so that eda with space remains hit', () => {
    expect(resolveAlias('eda ', 'Karo')).toEqual(KINSHIP_ALIASES_REGIONAL.Karo.eda)
    expect(resolveAlias(' eda', 'Karo')).toEqual(KINSHIP_ALIASES_REGIONAL.Karo.eda)
  })

  it('note contains trace source 1: KBBI VI e.da 1 Bt with reference notes/447', () => {
    expectNoteContains('Karo', 'eda', ['KBBI VI', 'e.da 1 Bt', 'notes/447'])
  })

  it('note contains trace source 2: OCR Dictionary Karo 2001 p. 64 address term toward istri abang', () => {
    expectNoteContains('Karo', 'eda', ['Kamus Karo 2001', 'hlm 64', 'istri abang'])
  })

  it('note contains trace source 3: van der Tuuk 1861 with reference notes/475', () => {
    expectNoteContains('Karo', 'eda', ['van der Tuuk 1861', 'notes/475', 'vokatif'])
  })

  it('note contains gloss Belanda broeder\'s vrouw and schoonzuster', () => {
    expectNoteContains('Karo', 'eda', ['broeder\'s vrouw', 'schoonzuster'])
  })

  it('note mentions THREE SOURCES and dual sense affine', () => {
    expectNoteContains('Karo', 'eda', ['TIGA SUMBER', 'dual makna affine'])
  })

  it('note does not contain an em dash character or a two-minus-sign substitute', () => {
    const note = regionalNote('Karo', 'eda')
    expect(note.includes('\u2014')).toBe(false)
    expect(note.includes('--')).toBe(false)
  })

  it('resolveAlias eda without a region returns null: eda exists only in the regional map for Karo', () => {
    expect(resolveAlias('eda')).toBeNull()
  })

  it('resolveAlias eda region Toba returns null', () => {
    expect(resolveAlias('eda', 'Toba')).toBeNull()
  })

  it('guard: e.da with dot returns null, the KBBI form is not a key', () => {
    expect(resolveAlias('e.da', 'Karo')).toBeNull()
  })

  it('guard: eda- with hyphen returns null', () => {
    expect(resolveAlias('eda-', 'Karo')).toBeNull()
  })

  it('guard: object Karo contains exactly 19 keys after lemirat enters (v202-i add-only, previous 18)', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang); v232-i bump 28 jadi 29 (alias kalimbubu simada dareh) (alias singerana) (alias kalimbubu siperdemui)
    expect(keys).toContain('eda')
    expect(keys).toContain('lemirat')
  })

  it('guard: no key eda1 and eda2 in object Karo', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)
    expect(keys).not.toContain('eda1')
    expect(keys).not.toContain('eda2')
    expect(resolveAlias('eda1', 'Karo')).toBeNull()
    expect(resolveAlias('eda2', 'Karo')).toBeNull()
  })

  it('regression: sepemeren remains kind cousin depth 1 region Karo', () => {
    const r = resolveAlias('sepemeren', 'Karo')
    expect(r?.kind).toBe('cousin')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo')
  })

  it('regression: unjuken remains kind property depth 0 region Karo', () => {
    const r = resolveAlias('unjuken', 'Karo')
    expect(r?.kind).toBe('property')
    expect(r?.depth).toBe(0)
    expect(r?.region).toBe('Karo')
  })

  it('regression: diberu remains kind partner depth 1 region Karo', () => {
    const r = resolveAlias('diberu', 'Karo')
    expect(r?.kind).toBe('partner')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo')
  })
})
