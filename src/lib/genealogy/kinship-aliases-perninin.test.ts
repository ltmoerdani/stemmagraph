import { describe, expect, it } from 'vitest'
import {
  KINSHIP_ALIASES_REGIONAL,
  resolveAlias,
} from './kinship-aliases'

// Evidence quad-source v238-i:
// karokab.blogspot.com 'Pengalon On Customary marriage Ethnic group Karo' 10 Aug 2022
//  verbatim "which to four is Pengalon Perninin. Pengalon perninin this
//  besarnya half from pengalon perkempun. which receive is kalimbubu
//  singalo perninin."
// karogaul.com Dec 2023 Juara R Ginting verbatim "Singalo Perkempun (B) is
//  mother from number 2 and number 4. While Singalo Perninin (A) is mother
//  from number 1 and number 3."
// pemudamergasilima.id 3 Jul 2023 (Buku Mutiara Hijau Culture Karo 2012, ed.
//  Sarjani Tarigan) verbatim "Perninin: is part mas kawin which diserahkan
//  similar to number 8."
// Taushiah UISU 12(2) 2022 DOI 10.30743/taushiah.v12i2.6370 two verbatim quotes
//  "Kalimbubu Singalo Perninin" (list group custom party woman)
describe('kinship-aliases kalimbubu singalo perninin Karo (v238-i, marriage depth 2, FOUR SOURCES)', () => {
  it('registered entry in the block Karo with all four fields complete', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu singalo perninin']
    expect(e).toBeDefined()
    expect(e.kind).toBe('pernikahan')
    expect(e.depth).toBe(2)
    expect(e.region).toBe('Karo')
  })

  it('positive: resolveAlias key compound canonical, kind marriage depth 2', () => {
    const r = resolveAlias('kalimbubu singalo perninin', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(2)
  })

  it('positive: normalization capitalization and double space', () => {
    expect(resolveAlias('Kalimbubu Singalo Perninin', 'Karo')?.depth).toBe(2)
    expect(resolveAlias('KALIMBUBU SINGALO PERNININ', 'Karo')?.depth).toBe(2)
    expect(resolveAlias('  kalimbubu  singalo  perninin ', 'Karo')?.depth).toBe(2)
  })

  it('note contains evidence quad-source complete', () => {
    const note = KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu singalo perninin'].note
    expect(note).toContain('karokab.blogspot.com')
    expect(note).toContain('karogaul.com')
    expect(note).toContain('pemudamergasilima.id')
    expect(note).toContain('Taushiah')
    expect(note).toContain('10.30743/taushiah.v12i2.6370')
  })

  it('the note records the placement disparity between parties across sources', () => {
    const note = KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu singalo perninin'].note
    expect(note).toContain('DISPARITAS')
    expect(note).toContain('pengantin perempuan')
    expect(note).toContain('tanpa hardcode region')
  })

  it('negative homonym: perninin bare (sense part mas kawin) not match', () => {
    expect(resolveAlias('perninin', 'Karo')).toBeNull()
    expect(KINSHIP_ALIASES_REGIONAL.Karo['perninin']).toBeUndefined()
  })

  it('negative partial compound: singalo perninin without kalimbubu not match', () => {
    expect(resolveAlias('singalo perninin', 'Karo')).toBeNull()
  })

  it('negative partial compound: kalimbubu perninin without singalo not match', () => {
    expect(resolveAlias('kalimbubu perninin', 'Karo')).toBeNull()
  })

  it('negative: without a region none (regional map)', () => {
    expect(resolveAlias('kalimbubu singalo perninin')).toBeNull()
  })

  it('negative: other region none', () => {
    expect(resolveAlias('kalimbubu singalo perninin', 'Toba')).toBeNull()
    expect(resolveAlias('kalimbubu singalo perninin', 'Simalungun')).toBeNull()
  })

  it('no collision: kalimbubu singalo perkempun remains old entry separate (pattern puang ni puang vs puang bare)', () => {
    const r = resolveAlias('kalimbubu singalo perkempun', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(2)
    expect(
      KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu singalo perkempun'],
    ).not.toBe(KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu singalo perninin'])
  })

  it('no collision: perbibin v237-i remains depth 1 and object separate', () => {
    const r = resolveAlias('kalimbubu singalo perbibin', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.depth).toBe(1)
    expect(
      KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu singalo perbibin'],
    ).not.toBe(KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu singalo perninin'])
  })

  it('no collision: negative reciprocity v227-i remains absent (metenget ersenina, metami man anak beru)', () => {
    expect(resolveAlias('metenget ersenina', 'Karo')).toBeNull()
    expect(KINSHIP_ALIASES_REGIONAL.Karo['metenget ersenina']).toBeUndefined()
    expect(resolveAlias('metami man anak beru', 'Karo')).toBeNull()
    expect(KINSHIP_ALIASES_REGIONAL.Karo['metami man anak beru']).toBeUndefined()
  })

  it('no collision: puang ni puang v234-i remains entry own, puang bare remains absent', () => {
    const r = resolveAlias('puang ni puang', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(2)
    expect(resolveAlias('puang', 'Karo')).toBeNull()
  })

  it('guard alphabetical position: perninin insertion between perkempun and ulu emas', () => {
    const sorted = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).sort()
    const i = sorted.indexOf('kalimbubu singalo perninin')
    expect(i).toBeGreaterThan(-1)
    expect(sorted[i - 1]).toBe('kalimbubu singalo perkempun')
    expect(sorted[i + 1]).toBe('kalimbubu singalo ulu emas')
  })

  it('guard: object Karo up exactly 34 becomes 35 keys, without duplicates', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v237-i bump 33 jadi 34 (alias kalimbubu singalo perbibin); v236-i bump 32 jadi 33 (singalo ulu emas); v235-i bump 31 jadi 32 (anak beru menteri); v234-i bump 30 jadi 31 (puang ni puang)
  })
})
