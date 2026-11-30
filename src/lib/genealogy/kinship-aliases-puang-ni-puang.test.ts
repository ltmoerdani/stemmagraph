import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

// Evidence DOI:
// Rambe et al. 2025 JAMPARING 3(1) DOI 10.57235/jamparing.v3i1.4771 line 188
//  (Kalimbubu of Puang Kalimbubu) and line 184 (tiers Kalimbubu, Puang Kalimbubu, Puang Ni Puang)
// Charismo Habeahan line 78-80 (tutur siwaluh: Kalimbubu, Puang Kalimbubu, Puang ni puang,
//  Senina, Sembuyak, anak beru, anak beru menteri, anak beru singukuri)
// Tarigan 2020 EUDL DOI 10.4108/eai.20-9-2019.2296621 line 80-88
//  (puang ni puang means the kalimbubu of puang kalimbubu of groom's family)
describe('kinship-aliases puang ni puang Karo (v234-i, marriage depth 2, kalimbubu from puang kalimbubu)', () => {
  it('registered entry in the block Karo with all four fields complete', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo['puang ni puang']
    expect(e).toBeDefined()
    expect(e.kind).toBe('pernikahan')
    expect(e.depth).toBe(2)
    expect(e.region).toBe('Karo')
  })

  it('positive: resolveAlias with region Karo, kind marriage depth 2', () => {
    const r = resolveAlias('puang ni puang', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(2)
  })

  it('positive: normalization capitalization and space', () => {
    expect(resolveAlias('Puang Ni Puang', 'Karo')?.depth).toBe(2)
    expect(resolveAlias('PUANG NI PUANG', 'Karo')?.depth).toBe(2)
    expect(resolveAlias('  puang  ni  puang ', 'Karo')?.depth).toBe(2)
  })

  it('negative: without a region none (regional map)', () => {
    expect(resolveAlias('puang ni puang')).toBeNull()
  })

  it('negative: other region none', () => {
    expect(resolveAlias('puang ni puang', 'Toba')).toBeNull()
    expect(resolveAlias('puang ni puang', 'Simalungun')).toBeNull()
  })

  it('negative: puang bare none, there is no key puang in the Karo map or global (homonym)', () => {
    expect(resolveAlias('puang', 'Karo')).toBeNull()
    expect(KINSHIP_ALIASES_REGIONAL.Karo['puang']).toBeUndefined()
    expect(KINSHIP_ALIASES['puang']).toBeUndefined()
  })

  it('negative: puang kalimbubu still matches old entry v226-i, not new entry v234-i', () => {
    const r = resolveAlias('puang kalimbubu', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(2)
    expect(r?.note).toContain('kalimbubu dari kalimbubu')
    expect(r?.note).toContain('v226-i')
    expect(r?.note).not.toContain('tier ketiga')
  })

  it('negative: ni bare none (homonym, ni only penghubung in compound)', () => {
    expect(resolveAlias('ni', 'Karo')).toBeNull()
    expect(KINSHIP_ALIASES_REGIONAL.Karo['ni']).toBeUndefined()
  })

  it('negative: truncated formula none (puang ni)', () => {
    expect(resolveAlias('puang ni', 'Karo')).toBeNull()
  })

  it('anti-collision v227-i: component metenget ersenina and metami man anak beru remains unregistered, mehamat man kalimbubu intact', () => {
    expect(resolveAlias('metenget ersenina', 'Karo')).toBeNull()
    expect(resolveAlias('metami man anak beru', 'Karo')).toBeNull()
    expect(resolveAlias('metenget', 'Karo')).toBeNull()
    expect(resolveAlias('metami', 'Karo')).toBeNull()
    const m = resolveAlias('mehamat man kalimbubu', 'Karo')
    expect(m).not.toBeNull()
    expect(m?.depth).toBe(2)
    expect(m?.note).toContain('tidak didaftarkan')
  })

  it('evidence: note tri-source contains DOI JAMPARING 2025 and Tarigan 2020 EUDL with line reference', () => {
    const note = resolveAlias('puang ni puang', 'Karo')?.note ?? ''
    expect(note).toContain('10.57235/jamparing.v3i1.4771')
    expect(note).toContain('baris 188')
    expect(note).toContain('baris 184')
    expect(note).toContain('10.4108/eai.20-9-2019.2296621')
    expect(note).toContain('baris 80-88')
  })

  it('evidence: verbatim JAMPARING kalimbubu of puang kalimbubu, tutur siwaluh Habeahan, and Tarigan groom family', () => {
    const note = resolveAlias('puang ni puang', 'Karo')?.note ?? ''
    expect(note).toContain('Kalimbubu of Puang Kalimbubu')
    expect(note).toContain('tutur siwaluh')
    expect(note).toContain('the kalimbubu of puang kalimbubu')
    expect(note).toContain("groom's family")
  })

  it('non-regression: alias Karo old remains intact, depth does not shift', () => {
    expect(resolveAlias('kalimbubu', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('anak beru', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('kalimbubu simada dareh', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('kalimbubu siperdemui', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('kalimbubu singalo bere-bere', 'Karo')?.depth).toBe(2)
    expect(resolveAlias('puang kalimbubu', 'Karo')?.depth).toBe(2)
    expect(resolveAlias('mehamat man kalimbubu', 'Karo')?.depth).toBe(2)
  })

  it('guard: object Karo up exactly 30 becomes 31 keys, puang ni puang alphabetical insertion between puang kalimbubu and sepemeren', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang)
    expect(keys).toContain('puang ni puang')
    const sorted = [...keys].sort()
    const i = sorted.indexOf('puang ni puang')
    expect(sorted[i - 1]).toBe('puang kalimbubu')
    expect(sorted[i + 1]).toBe('sepemeren')
  })
})
