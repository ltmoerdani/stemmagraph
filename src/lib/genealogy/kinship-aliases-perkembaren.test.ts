import { describe, expect, it } from 'vitest'
import {
  KINSHIP_ALIASES,
  KINSHIP_ALIASES_REGIONAL,
  resolveAlias,
} from './kinship-aliases'

// Evidence tri-source v239-i:
// pemudamergasilima.id 3 Jul 2023 (Buku Mutiara Hijau Culture Karo 2012, ed.
//  Sarjani Tarigan) verbatim "Perkembaren: is part mas kawin which
//  diserahkan to anak beru from family father wedding couple woman."
// Taushiah UISU 12(2) 2022 DOI 10.30743/taushiah.v12i2.6370: Sirembah Kulau
//  and Perkembaren equivalent bibi from father / turang father (sisi father)
// Language Literacy UISU 6(2) 2022 DOI 10.30743/ll.v6i2.5974 Sample 10:
//  perkembaren = a part of dowry given to anak beru
// Placement disparity placement recorded honestly in the note entry: PMS part mas kawin,
// Taushiah kinship term; entry follows PMS (mas kawin, sirembah kulau).
// Context positive mapped kind marriage in the Karo marriage-custom context.
describe('kinship-aliases perkembaren Karo (v239-i, marriage depth 1, THREE SOURCES)', () => {
  it('registered entry in the block Karo with all four fields complete', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo['perkembaren']
    expect(e).toBeDefined()
    expect(e.kind).toBe('pernikahan')
    expect(e.depth).toBe(1)
    expect(e.region).toBe('Karo')
  })

  it('positive context: custom marriage: resolveAlias perkembaren Karo, kind marriage depth 1', () => {
    const r = resolveAlias('perkembaren', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(1)
  })

  it('positive: normalization capitalization and space', () => {
    expect(resolveAlias('Perkembaren', 'Karo')?.kind).toBe('pernikahan')
    expect(resolveAlias('PERKEMBAREN', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('  perkembaren  ', 'Karo')?.kind).toBe('pernikahan')
  })

  it('negative: lemma bare without a region not match', () => {
    expect(resolveAlias('perkembaren')).toBeNull()
  })

  it('negative: lemma bare in other region not match', () => {
    expect(resolveAlias('perkembaren', 'Toba')).toBeNull()
    expect(resolveAlias('perkembaren', 'Simalungun')).toBeNull()
  })

  it('negative: main map KINSHIP_ALIASES not mendaftarkan perkembaren', () => {
    expect(KINSHIP_ALIASES['perkembaren']).toBeUndefined()
  })

  it('note entry contains evidence DOI Taushiah and Language Literacy', () => {
    const note = KINSHIP_ALIASES_REGIONAL.Karo['perkembaren'].note
    expect(note).toContain('10.30743/taushiah.v12i2.6370')
    expect(note).toContain('10.30743/ll.v6i2.5974')
    expect(note).toContain('pemudamergasilima.id')
    expect(note).toContain('DISPARITAS')
  })

  it('alphabetical position: perkembaren in between pak uda and puang kalimbubu', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).sort()
    const i = keys.indexOf('perkembaren')
    expect(i).toBeGreaterThan(keys.indexOf('pak uda'))
    expect(i).toBeLessThan(keys.indexOf('puang kalimbubu'))
  })

  it('anti-collision: puang ni puang remains marriage depth 2', () => {
    const r = resolveAlias('puang ni puang', 'Karo')
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(2)
  })

  it('anti-collision: kalimbubu singalo bere-bere remains marriage depth 2', () => {
    const r = resolveAlias('kalimbubu singalo bere-bere', 'Karo')
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(2)
  })

  it('anti-collision: kalimbubu singalo perkempun and perninin remains marriage depth 2', () => {
    expect(resolveAlias('kalimbubu singalo perkempun', 'Karo')?.depth).toBe(2)
    expect(resolveAlias('kalimbubu singalo perninin', 'Karo')?.depth).toBe(2)
  })

  it('anti-collision: kalimbubu singalo perbibin remains marriage depth 1', () => {
    const r = resolveAlias('kalimbubu singalo perbibin', 'Karo')
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(1)
  })

  it('anti-collision: formula compound metenget and metami remains unregistered', () => {
    expect(resolveAlias('metenget ersenina', 'Karo')).toBeNull()
    expect(resolveAlias('metami man anak beru', 'Karo')).toBeNull()
  })
})
