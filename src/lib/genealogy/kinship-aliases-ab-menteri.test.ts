import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

// Evidence DOI:
// Ginting 2017 OSF Preprints DOI 10.31227/osf.io/mz6kh_v1 line 1403
//  (Anak Beru from Anak Beru) and line 1407-1410 (support and advisor in landan)
// Charismo Habeahan line 80 (tutur siwaluh: Kalimbubu, Puang Kalimbubu, Puang ni puang,
//  Senina, Sembuyak, anak beru, anak beru menteri, anak beru singukuri)
describe('kinship-aliases anak beru menteri Karo (v235-i, compound anak beru phase ii, marriage depth 1)', () => {
  it('registered entry in the block Karo with all four fields complete', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo['anak beru menteri']
    expect(e).toBeDefined()
    expect(e.kind).toBe('pernikahan')
    expect(e.depth).toBe(1)
    expect(e.region).toBe('Karo')
  })

  it('positive: resolveAlias region Karo kind marriage depth 1', () => {
    const r = resolveAlias('anak beru menteri', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo')
  })

  it('positive: normalization capitalization and space', () => {
    expect(resolveAlias('Anak Beru Menteri', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('ANAK BERU MENTERI', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('  anak  beru  menteri ', 'Karo')?.depth).toBe(1)
  })

  it('negative: without a region none (regional map)', () => {
    expect(resolveAlias('anak beru menteri')).toBeNull()
  })

  it('negative: other region none', () => {
    expect(resolveAlias('anak beru menteri', 'Toba')).toBeNull()
    expect(resolveAlias('anak beru menteri', 'Simalungun')).toBeNull()
  })

  it('negative: menteri bare none, four-word compound must be complete', () => {
    expect(resolveAlias('menteri', 'Karo')).toBeNull()
  })

  it('negative: anak beru bare still matches existing entry anak beru (marriage depth 1)', () => {
    const r = resolveAlias('anak beru', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(1)
    expect(r?.note?.startsWith('anak beru Karo')).toBe(true)
  })

  it('negative: anak beru singukuri none, single-source HELD BACK must not yet become a key', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo['anak beru singukuri']).toBeUndefined()
    expect(resolveAlias('anak beru singukuri', 'Karo')).toBeNull()
  })

  it('anti-collision v227-i: component formula metami man anak beru remains absent as key', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo['metami man anak beru']).toBeUndefined()
    expect(resolveAlias('metami man anak beru', 'Karo')).toBeNull()
  })

  it('non-regression: key anak beru basis does not shift, entry menteri separate', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo['anak beru']).toBeDefined()
    expect(KINSHIP_ALIASES_REGIONAL.Karo['anak beru'].depth).toBe(1)
    expect(KINSHIP_ALIASES_REGIONAL.Karo['anak beru menteri']).not.toBe(
      KINSHIP_ALIASES_REGIONAL.Karo['anak beru'],
    )
  })

  it('guard alphabetical position: alphabetical insertion between anak beru and bapa nguda', () => {
    const sorted = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).sort()
    const i = sorted.indexOf('anak beru menteri')
    expect(sorted[i - 1]).toBe('anak beru')
    expect(sorted[i + 1]).toBe('bapa nguda')
  })

  it('guard: object Karo up exactly 31 becomes 32 keys, without duplicates', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang)
  })
})
